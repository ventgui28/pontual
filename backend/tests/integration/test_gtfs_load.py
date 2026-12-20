import csv
import io
import zipfile
from datetime import UTC, datetime
from pathlib import Path

import asyncpg
import pytest
from helpers import FIXTURES
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from pontual.db.repository import Repository, RunRecord
from pontual.gtfs.load import TABLES, load_feed

NOW = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)
FEED = FIXTURES / "gtfs.zip"


async def rows(engine: AsyncEngine, sql: str) -> list[tuple[object, ...]]:
    async with engine.connect() as connection:
        return [tuple(row) for row in await connection.execute(text(sql))]


async def scalar(engine: AsyncEngine, sql: str) -> object:
    return (await rows(engine, sql))[0][0]


def rewrite(target: Path, name: str, old: str, new: str) -> Path:
    with zipfile.ZipFile(FEED) as source, zipfile.ZipFile(target, "w") as out:
        for member in source.namelist():
            content = source.read(member).decode("utf-8-sig")
            if member == name:
                assert old in content
                content = content.replace(old, new)
            out.writestr(member, content)
    return target


def in_metres(target: Path, plan: str) -> Path:
    """The fixture with the distances of one plan in metres, as some agencies publish them."""
    with zipfile.ZipFile(FEED) as source, zipfile.ZipFile(target, "w") as out:
        for member in source.namelist():
            content = source.read(member).decode("utf-8-sig")
            if member == "stop_times.txt":
                reader = csv.DictReader(io.StringIO(content, newline=""))
                assert reader.fieldnames is not None
                buffer = io.StringIO()
                writer = csv.DictWriter(buffer, reader.fieldnames)
                writer.writeheader()
                converted = 0
                for row in reader:
                    if row["trip_id"].startswith(plan) and row["shape_dist_traveled"]:
                        row["shape_dist_traveled"] = str(float(row["shape_dist_traveled"]) * 1000)
                        converted += 1
                    writer.writerow(row)
                assert converted
                content = buffer.getvalue()
            out.writestr(member, content)
    return target


async def schema_of(engine: AsyncEngine) -> list[tuple[object, ...]]:
    names = ", ".join(f"'{table}'" for table in TABLES)
    return await rows(
        engine,
        f"SELECT tablename, indexname, indexdef FROM pg_indexes "  # noqa: S608
        f"WHERE schemaname = 'public' AND tablename IN ({names}) ORDER BY 1, 2",
    )


async def test_loads_the_feed(engine: AsyncEngine, migrated_url: str) -> None:
    before = await schema_of(engine)

    result = await load_feed(migrated_url, FEED, "a", NOW)

    assert result.changed
    assert result.stop_times == 2551
    assert await scalar(engine, "SELECT count(*) FROM line") == 3
    assert await scalar(engine, "SELECT count(*) FROM stop") == 310
    assert await scalar(engine, "SELECT count(*) FROM trip") == 37
    # Patterns are the shapes, which is what vehicles report as pattern_id.
    assert (
        await scalar(engine, "SELECT count(*) FROM pattern WHERE id = '[0YAF4][LA77N]1253_0_3'")
        == 1
    )
    assert await scalar(engine, "SELECT stop_id FROM stop_alias WHERE alias = '010009'") == "310009"
    assert await scalar(engine, "SELECT max(scheduled_arrival) FROM stop_time") > 86_400  # type: ignore[operator]
    assert await rows(engine, "SELECT sha256, valid_from::text, valid_to::text FROM gtfs_feed") == [
        ("a", "2026-12-18", "2027-06-30")
    ]
    # The swapped-in tables have the same indexes as the migrated ones.
    assert await schema_of(engine) == before


@pytest.mark.parametrize("metres_plan", [None, "[4MRT5]"])
async def test_stop_distances_are_in_metres(
    engine: AsyncEngine, migrated_url: str, tmp_path: Path, metres_plan: str | None
) -> None:
    path = in_metres(tmp_path / "mixed.zip", metres_plan) if metres_plan else FEED

    await load_feed(migrated_url, path, "a", NOW)

    # The last stop of a pattern is about as far along as its shape is long.
    ratios = await rows(
        engine,
        "SELECT p.id, max(s.dist_traveled_m) / ST_Length(p.shape::geography) "
        "FROM pattern p JOIN pattern_stop s ON s.pattern_id = p.id GROUP BY p.id",
    )
    assert len(ratios) == 9
    for pattern_id, ratio in ratios:
        assert ratio == pytest.approx(1, abs=0.1), pattern_id


async def test_reloads_only_when_the_hash_changes(
    engine: AsyncEngine, migrated_url: str, tmp_path: Path
) -> None:
    await load_feed(migrated_url, FEED, "a", NOW)
    renamed = rewrite(tmp_path / "new.zip", "stops.txt", "Rua Vasco da Gama (Fábrica)", "Novo")

    same = await load_feed(migrated_url, renamed, "a", NOW)
    assert not same.changed
    # A connection opened before the swap keeps working after it.
    async with engine.connect() as connection:
        query = text("SELECT name FROM stop WHERE id = '100005'")
        assert (await connection.execute(query)).scalar_one() == "Rua Vasco da Gama (Fábrica)"
        await connection.commit()
        assert (await load_feed(migrated_url, renamed, "b", NOW)).changed
        assert (await connection.execute(query)).scalar_one() == "Novo"
    assert await scalar(engine, "SELECT count(*) FROM gtfs_feed") == 2
    assert await scalar(engine, "SELECT count(*) FROM stop") == 310


async def test_a_failed_load_keeps_the_previous_feed(
    engine: AsyncEngine, migrated_url: str, tmp_path: Path
) -> None:
    await load_feed(migrated_url, FEED, "a", NOW)
    # A repeated stop breaks the primary key, after most of the work is done.
    with zipfile.ZipFile(FEED) as source:
        stops = source.read("stops.txt").decode("utf-8-sig")
    broken = rewrite(
        tmp_path / "broken.zip", "stops.txt", stops, stops + stops.split("\n")[1] + "\n"
    )

    with pytest.raises(asyncpg.UniqueViolationError):
        await load_feed(migrated_url, broken, "b", NOW)

    assert await scalar(engine, "SELECT count(*) FROM stop") == 310
    assert await scalar(engine, "SELECT count(*) FROM gtfs_feed") == 1
    assert await scalar(engine, "SELECT to_regnamespace('gtfs_staging') IS NULL") is True


async def test_last_success(engine: AsyncEngine) -> None:
    repository = Repository(engine)
    assert await repository.last_success("gtfs") is None

    await repository.record_run(RunRecord(NOW, "gtfs", "ok", 1, 1))
    await repository.record_run(RunRecord(datetime.now(UTC), "gtfs", "error", 0, 1, "x"))

    assert await repository.last_success("gtfs") == NOW
