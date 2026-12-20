"""Load a GTFS zip into the database, replacing the previous feed atomically.

New tables are filled in the schema gtfs_staging, with the constraints and indexes copied from the
ones in public, and then moved into public. Everything happens in one transaction: readers see the
old feed until the commit, and any failure leaves it untouched.
"""

import zipfile
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import asyncpg

from pontual.gtfs import feed as gtfs
from pontual.gtfs.feed import FeedError

STAGING = "gtfs_staging"
TABLES = (
    "line",
    "pattern",
    "stop",
    "stop_alias",
    "pattern_stop",
    "trip",
    "stop_time",
    "calendar_date",
)
# Serialises concurrent loads (the daily job and `make gtfs`).
_LOCK_KEY = 7_417_001
# Published distance divided by the shape length in metres: about 0.001 for kilometres and 1 for
# metres. This is the geometric mean of the two.
_KILOMETRES_BELOW = 0.001**0.5


@dataclass(frozen=True)
class LoadResult:
    changed: bool
    stop_times: int = 0


def dsn(database_url: str) -> str:
    """asyncpg does not understand the SQLAlchemy driver suffix."""
    return database_url.replace("postgresql+asyncpg://", "postgresql://", 1)


async def load_feed(
    database_url: str, path: Path, sha256: str, downloaded_at: datetime
) -> LoadResult:
    """Load `path` unless it is the feed already in the database."""
    with zipfile.ZipFile(path) as archive:
        gtfs.check(archive)
        connection = await asyncpg.connect(dsn(database_url))
        try:
            async with connection.transaction():
                await connection.execute("SELECT pg_advisory_xact_lock($1)", _LOCK_KEY)
                current = await connection.fetchval(
                    "SELECT sha256 FROM gtfs_feed ORDER BY id DESC LIMIT 1"
                )
                if current == sha256:
                    return LoadResult(changed=False)
                await _create_staging(connection)
                stop_times = await _fill(connection, archive)
                await _copy_indexes(connection)
                await _swap(connection)
                await _record_feed(connection, archive, sha256, downloaded_at)
        finally:
            await connection.close()
    return LoadResult(changed=True, stop_times=stop_times)


async def _create_staging(connection: asyncpg.Connection) -> None:
    await connection.execute(f"DROP SCHEMA IF EXISTS {STAGING} CASCADE")
    await connection.execute(f"CREATE SCHEMA {STAGING}")
    for table in TABLES:
        await connection.execute(
            f"CREATE TABLE {STAGING}.{table} "
            f"(LIKE public.{table} INCLUDING DEFAULTS INCLUDING COMMENTS)"
        )


async def _copy(
    connection: asyncpg.Connection,
    table: str,
    columns: Sequence[str],
    records: Iterable[tuple[object, ...]],
    schema: str | None = None,
) -> None:
    await connection.copy_records_to_table(
        table, records=records, columns=list(columns), schema_name=schema
    )


async def _fill(connection: asyncpg.Connection, archive: zipfile.ZipFile) -> int:
    await connection.execute(
        """
        CREATE TEMP TABLE raw_stop (id text, name text, lat float8, lon float8, municipality text)
            ON COMMIT DROP;
        CREATE TEMP TABLE raw_shape_point (shape_id text, seq int, lat float8, lon float8)
            ON COMMIT DROP;
        CREATE TEMP TABLE raw_pattern (
            id text PRIMARY KEY, line_id text, direction smallint, headsign text) ON COMMIT DROP;
        CREATE TEMP TABLE raw_stop_time (
            trip_id text, seq int, stop_id text, arrival int, dist real) ON COMMIT DROP;
        """
    )

    line_of_route = await _fill_lines(connection, archive)
    await _fill_trips(connection, archive, line_of_route)
    await _fill_stops(connection, archive)

    await _copy(
        connection,
        "raw_shape_point",
        ("shape_id", "seq", "lat", "lon"),
        (
            (
                row["shape_id"],
                int(row["shape_pt_sequence"]),
                float(row["shape_pt_lat"]),
                float(row["shape_pt_lon"]),
            )
            for row in gtfs.read_rows(archive, "shapes.txt")
        ),
    )
    await connection.execute(
        f"""
        INSERT INTO {STAGING}.pattern (id, line_id, direction, headsign, shape)
        SELECT p.id, p.line_id, p.direction, p.headsign,
               ST_SetSRID(ST_MakeLine(ST_MakePoint(s.lon, s.lat) ORDER BY s.seq), 4326)
        FROM raw_pattern p JOIN raw_shape_point s ON s.shape_id = p.id
        GROUP BY p.id, p.line_id, p.direction, p.headsign
        HAVING count(*) >= 2
        """
    )

    await _copy(
        connection,
        "raw_stop_time",
        ("trip_id", "seq", "stop_id", "arrival", "dist"),
        _stop_time_records(archive),
    )
    await connection.execute(
        f"""
        INSERT INTO {STAGING}.stop_time (trip_id, sequence, stop_id, scheduled_arrival)
        SELECT trip_id, seq, stop_id, arrival FROM raw_stop_time
        """
    )
    # The stops of a pattern are those of its longest trip. The unit of their distances differs
    # between agencies and is not declared, so it is inferred for each pattern from its shape.
    await connection.execute(
        f"""
        WITH longest AS (
            SELECT DISTINCT ON (t.pattern_id) t.pattern_id, t.id AS trip_id
            FROM {STAGING}.trip t
            JOIN (SELECT trip_id, count(*) AS n FROM raw_stop_time GROUP BY trip_id) c
              ON c.trip_id = t.id
            ORDER BY t.pattern_id, c.n DESC, t.id
        ),
        unit AS (
            SELECT l.pattern_id, l.trip_id,
                   CASE WHEN max(r.dist) < $1 * ST_Length(p.shape::geography)
                        THEN 1000 ELSE 1 END AS metres
            FROM longest l
            JOIN raw_stop_time r ON r.trip_id = l.trip_id
            LEFT JOIN {STAGING}.pattern p ON p.id = l.pattern_id
            GROUP BY l.pattern_id, l.trip_id, p.shape
        )
        INSERT INTO {STAGING}.pattern_stop (pattern_id, sequence, stop_id, dist_traveled_m)
        SELECT u.pattern_id, r.seq, r.stop_id, r.dist * u.metres
        FROM unit u JOIN raw_stop_time r ON r.trip_id = u.trip_id
        """,
        _KILOMETRES_BELOW,
    )

    await _copy(
        connection,
        "calendar_date",
        ("service_id", "date"),
        (
            (row["service_id"], gtfs.gtfs_date(row["date"]))
            for row in gtfs.read_rows(archive, "calendar_dates.txt")
            if row["exception_type"] == "1"
        ),
        schema=STAGING,
    )
    count: int = await connection.fetchval(f"SELECT count(*) FROM {STAGING}.stop_time")
    return count


def _stop_time_records(archive: zipfile.ZipFile) -> Iterator[tuple[object, ...]]:
    for row in gtfs.read_rows(archive, "stop_times.txt"):
        yield (
            row["trip_id"],
            int(row["stop_sequence"]),
            row["stop_id"],
            gtfs.seconds(row["arrival_time"] or row.get("departure_time", "")),
            gtfs.distance(row.get("shape_dist_traveled", "")),
        )


async def _fill_lines(connection: asyncpg.Connection, archive: zipfile.ZipFile) -> dict[str, str]:
    """A line is a route_short_name; its routes are the directions and variants."""
    line_of_route: dict[str, str] = {}
    lines: dict[str, tuple[object, ...]] = {}
    for row in sorted(gtfs.read_rows(archive, "routes.txt"), key=lambda r: r["route_id"]):
        line_id = row["route_short_name"]
        line_of_route[row["route_id"]] = line_id
        lines.setdefault(
            line_id,
            (
                line_id,
                line_id,
                row["route_long_name"],
                row.get("route_color") or None,
                row.get("route_text_color") or None,
            ),
        )
    await _copy(
        connection,
        "line",
        ("id", "short_name", "long_name", "color", "text_color"),
        lines.values(),
        schema=STAGING,
    )
    return line_of_route


async def _fill_trips(
    connection: asyncpg.Connection, archive: zipfile.ZipFile, line_of_route: dict[str, str]
) -> None:
    patterns: dict[str, tuple[object, ...]] = {}
    trips: list[tuple[object, ...]] = []
    for row in gtfs.read_rows(archive, "trips.txt"):
        shape_id = row["shape_id"]
        line_id = line_of_route.get(row["route_id"])
        if line_id is None:
            raise FeedError(f"trip {row['trip_id']} has an unknown route")
        # The pattern_id that vehicles report is the shape_id (not trips.pattern_id).
        trips.append((row["trip_id"], shape_id, row["service_id"]))
        direction = row.get("direction_id")
        patterns.setdefault(
            shape_id,
            (
                shape_id,
                line_id,
                int(direction) if direction else None,
                row.get("trip_headsign") or None,
            ),
        )
    await _copy(connection, "trip", ("id", "pattern_id", "service_id"), trips, schema=STAGING)
    await _copy(
        connection, "raw_pattern", ("id", "line_id", "direction", "headsign"), patterns.values()
    )


async def _fill_stops(connection: asyncpg.Connection, archive: zipfile.ZipFile) -> None:
    stops: list[tuple[object, ...]] = []
    candidates: list[tuple[str, str]] = []
    for row in gtfs.read_rows(archive, "stops.txt"):
        stop_id = row["stop_id"]
        stops.append(
            (
                stop_id,
                row["stop_name"],
                float(row["stop_lat"]),
                float(row["stop_lon"]),
                row.get("municipality_name") or None,
            )
        )
        candidates.extend((alias, stop_id) for alias in gtfs.legacy_ids(row.get("legacy_ids", "")))
    await _copy(connection, "raw_stop", ("id", "name", "lat", "lon", "municipality"), stops)
    await connection.execute(
        f"""
        INSERT INTO {STAGING}.stop (id, name, location, municipality)
        SELECT id, name, ST_SetSRID(ST_MakePoint(lon, lat), 4326), municipality FROM raw_stop
        """
    )
    # A current ID always wins over an old one; between two old ones, the lowest stop ID.
    current = {stop[0] for stop in stops}
    aliases: dict[str, str] = {}
    for alias, stop_id in sorted(candidates, key=lambda pair: (pair[1], pair[0])):
        if alias not in current:
            aliases.setdefault(alias, stop_id)
    await _copy(connection, "stop_alias", ("alias", "stop_id"), aliases.items(), schema=STAGING)


async def _copy_indexes(connection: asyncpg.Connection) -> None:
    """Give the staging tables the constraints and indexes of the current ones, same names."""
    for table in TABLES:
        constraints = await connection.fetch(
            "SELECT conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint "
            "WHERE conrelid = $1::regclass AND contype IN ('p', 'u')",
            f"public.{table}",
        )
        for row in constraints:
            await connection.execute(
                f'ALTER TABLE {STAGING}.{table} ADD CONSTRAINT "{row["conname"]}" '
                f"{row['definition']}"
            )
        indexes = await connection.fetch(
            "SELECT pg_get_indexdef(indexrelid) AS definition FROM pg_index "
            "WHERE indrelid = $1::regclass AND NOT EXISTS "
            "(SELECT 1 FROM pg_constraint WHERE conindid = indexrelid)",
            f"public.{table}",
        )
        for row in indexes:
            definition: str = row["definition"]
            await connection.execute(
                definition.replace(f" ON public.{table} ", f" ON {STAGING}.{table} ", 1)
            )
        await connection.execute(f"ANALYZE {STAGING}.{table}")


async def _swap(connection: asyncpg.Connection) -> None:
    for table in TABLES:
        await connection.execute(f"DROP TABLE public.{table}")
        await connection.execute(f"ALTER TABLE {STAGING}.{table} SET SCHEMA public")
    await connection.execute(f"DROP SCHEMA {STAGING}")


async def _record_feed(
    connection: asyncpg.Connection,
    archive: zipfile.ZipFile,
    sha256: str,
    downloaded_at: datetime,
) -> None:
    info = (
        next(gtfs.read_rows(archive, "feed_info.txt"), None)
        if "feed_info.txt" in archive.namelist()
        else None
    )
    await connection.execute(
        "INSERT INTO gtfs_feed (sha256, downloaded_at, valid_from, valid_to) "
        "VALUES ($1, $2, $3, $4)",
        sha256,
        downloaded_at,
        gtfs.optional_date(info.get("feed_start_date")) if info else None,
        gtfs.optional_date(info.get("feed_end_date")) if info else None,
    )
