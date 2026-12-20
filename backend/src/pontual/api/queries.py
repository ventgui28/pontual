"""Reads from Postgres. Plain SQL: the queries are spatial and depend on the service calendar."""

from collections.abc import Collection, Sequence
from datetime import date, datetime, timedelta

from sqlalchemy import bindparam, text
from sqlalchemy.ext.asyncio import AsyncConnection

from pontual.api import schemas
from pontual.gtfs.service_day import lisbon_date, service_day_start

# A pattern is shown if it has trips from yesterday (still running after midnight) to next week.
ACTIVE_DAYS_AHEAD = 7

_COLOUR = "'#' || {column}"
_LINE_COLUMNS = (
    f"l.id, l.short_name, l.long_name, {_COLOUR.format(column='l.color')} AS color, "
    f"{_COLOUR.format(column='l.text_color')} AS text_color"
)
_STOP_COLUMNS = "s.id, s.name, ST_Y(s.location) AS lat, ST_X(s.location) AS lon, s.municipality"

# Two plans can hold the same path under different IDs ("[PLAN]..."); keep the one in use first.
_ACTIVE_PATTERNS = r"""
    SELECT DISTINCT ON (regexp_replace(p.id, '^\[[^]]*\]', '')) p.id
    FROM pattern p
    JOIN trip t ON t.pattern_id = p.id
    JOIN calendar_date c ON c.service_id = t.service_id AND c.date BETWEEN :since AND :until
    WHERE {where}
    GROUP BY p.id
    ORDER BY regexp_replace(p.id, '^\[[^]]*\]', ''), min(c.date), p.id
"""


def _window(now: datetime) -> dict[str, date]:
    today = lisbon_date(now)
    return {
        "since": today - timedelta(days=1),
        "until": today + timedelta(days=ACTIVE_DAYS_AHEAD),
    }


async def lines(connection: AsyncConnection) -> list[schemas.Line]:
    result = await connection.execute(text(f"SELECT {_LINE_COLUMNS} FROM line l ORDER BY l.id"))
    return [schemas.Line.model_validate(dict(row)) for row in result.mappings()]


async def line(
    connection: AsyncConnection, line_id: str, now: datetime
) -> schemas.LineDetail | None:
    found = (
        (
            await connection.execute(
                text(f"SELECT {_LINE_COLUMNS} FROM line l WHERE l.id = :id"), {"id": line_id}
            )
        )
        .mappings()
        .first()
    )
    if found is None:
        return None
    patterns = (
        (
            await connection.execute(
                text(
                    f"""
                WITH active AS ({_ACTIVE_PATTERNS.format(where="p.line_id = :id")})
                SELECT p.id, p.direction, p.headsign, ST_AsGeoJSON(p.shape, 6)::json AS shape
                FROM pattern p JOIN active USING (id)
                ORDER BY p.direction, p.headsign, p.id
                """
                ),
                {"id": line_id, **_window(now)},
            )
        )
        .mappings()
        .all()
    )
    stops: dict[str, list[schemas.PatternStop]] = {row["id"]: [] for row in patterns}
    if stops:
        query = text(
            f"""
            SELECT ps.pattern_id, ps.sequence, ps.dist_traveled_m, {_STOP_COLUMNS}
            FROM pattern_stop ps JOIN stop s ON s.id = ps.stop_id
            WHERE ps.pattern_id IN :patterns
            ORDER BY ps.pattern_id, ps.sequence
            """
        ).bindparams(bindparam("patterns", expanding=True))
        for row in (await connection.execute(query, {"patterns": list(stops)})).mappings():
            stops[row["pattern_id"]].append(schemas.PatternStop.model_validate(dict(row)))
    return schemas.LineDetail.model_validate(
        {**found, "patterns": [{**row, "stops": stops[row["id"]]} for row in patterns]}
    )


def _like(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


async def stops(
    connection: AsyncConnection,
    bbox: tuple[float, float, float, float] | None,
    q: str | None,
    limit: int,
) -> list[schemas.Stop]:
    conditions: list[str] = []
    values: dict[str, object] = {"limit": limit}
    if bbox is not None:
        conditions.append("s.location && ST_MakeEnvelope(:west, :south, :east, :north, 4326)")
        values.update(zip(("west", "south", "east", "north"), bbox, strict=True))
    if q is not None:
        conditions.append("unaccent(s.name) ILIKE unaccent(:q)")
        values["q"] = _like(q)
    where = " AND ".join(conditions) or "TRUE"
    result = await connection.execute(
        text(
            f"SELECT {_STOP_COLUMNS} FROM stop s WHERE {where} ORDER BY s.name, s.id LIMIT :limit"
        ),
        values,
    )
    return [schemas.Stop.model_validate(dict(row)) for row in result.mappings()]


async def find_stop(connection: AsyncConnection, stop_id: str) -> schemas.Stop | None:
    """By current or old ID."""
    query = text(
        f"""
        SELECT {_STOP_COLUMNS} FROM stop s
        WHERE s.id = COALESCE(
            (SELECT id FROM stop WHERE id = :id),
            (SELECT stop_id FROM stop_alias WHERE alias = :id))
        """
    )
    row = (await connection.execute(query, {"id": stop_id})).mappings().first()
    return None if row is None else schemas.Stop.model_validate(dict(row))


async def old_stop_ids(connection: AsyncConnection, stop_ids: Sequence[str]) -> list[str]:
    """Former IDs of these stops. The live data of the source still uses some of them."""
    query = text(
        """
        SELECT alias FROM stop_alias
        WHERE stop_id = ANY(:ids) AND alias NOT IN (SELECT id FROM stop)
        ORDER BY alias
        """
    )
    return list((await connection.execute(query, {"ids": list(stop_ids)})).scalars())


async def lines_of_stop(
    connection: AsyncConnection, stop_id: str, now: datetime
) -> list[schemas.Line]:
    where = "p.id IN (SELECT pattern_id FROM pattern_stop WHERE stop_id = :id)"
    query = text(
        f"""
        WITH active AS ({_ACTIVE_PATTERNS.format(where=where)})
        SELECT {_LINE_COLUMNS} FROM line l
        WHERE l.id IN (SELECT p.line_id FROM pattern p JOIN active USING (id))
        ORDER BY l.id
        """
    )
    result = await connection.execute(query, {"id": stop_id, **_window(now)})
    return [schemas.Line.model_validate(dict(row)) for row in result.mappings()]


async def arrivals(
    connection: AsyncConnection, stop_id: str, now: datetime, limit: int
) -> list[schemas.Arrival]:
    """Next scheduled arrivals, from yesterday's, today's and tomorrow's service days."""
    query = text(
        """
        SELECT st.trip_id, t.pattern_id, p.line_id, p.headsign, st.scheduled_arrival
        FROM stop_time st
        JOIN trip t ON t.id = st.trip_id
        JOIN pattern p ON p.id = t.pattern_id
        JOIN calendar_date c ON c.service_id = t.service_id AND c.date = :day
        WHERE st.stop_id = :id AND st.scheduled_arrival >= :after
        ORDER BY st.scheduled_arrival, st.trip_id
        LIMIT :limit
        """
    )
    found: list[schemas.Arrival] = []
    for offset in (-1, 0, 1):
        day = lisbon_date(now) + timedelta(days=offset)
        start = service_day_start(day)
        values = {
            "id": stop_id,
            "day": day,
            "after": int((now - start).total_seconds()),
            "limit": limit,
        }
        for row in (await connection.execute(query, values)).mappings():
            scheduled = start + timedelta(seconds=row["scheduled_arrival"])
            found.append(schemas.Arrival.model_validate({**row, "scheduled_arrival": scheduled}))
    return sorted(found, key=lambda a: (a.scheduled_arrival, a.trip_id))[:limit]


async def headsigns(connection: AsyncConnection, pattern_ids: Collection[str]) -> dict[str, str]:
    if not pattern_ids:
        return {}
    query = text(
        "SELECT id, headsign FROM pattern WHERE id IN :ids AND headsign IS NOT NULL"
    ).bindparams(bindparam("ids", expanding=True))
    result = await connection.execute(query, {"ids": list(pattern_ids)})
    return {row.id: row.headsign for row in result}


async def last_ingest(connection: AsyncConnection) -> datetime | None:
    query = text(
        "SELECT max(started_at) FROM ingest_run WHERE source = 'vehicles' AND status = 'ok'"
    )
    value: datetime | None = (await connection.execute(query)).scalar_one()
    return value


async def feed(connection: AsyncConnection) -> schemas.Feed | None:
    query = text(
        "SELECT sha256, downloaded_at, valid_from, valid_to FROM gtfs_feed ORDER BY id DESC LIMIT 1"
    )
    row = (await connection.execute(query)).mappings().first()
    return None if row is None else schemas.Feed.model_validate(dict(row))
