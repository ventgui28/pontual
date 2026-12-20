import json
from datetime import UTC, datetime

import httpx
from helpers import Record, moved
from pydantic import JsonValue
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from pontual.carris.client import CarrisClient
from pontual.db.repository import Repository
from pontual.ingestor.service import Ingestor
from pontual.ingestor.snapshot import CHANNEL, KEY_PREFIX, Snapshot


def current(records: list[Record]) -> list[Record]:
    """Shift the fixture to the present, so Redis expiry behaves as in production."""
    newest = max(int(str(r["timestamp"])) for r in records)
    shift = int(datetime.now(UTC).timestamp() * 1000) - newest
    return [moved(r, shift) for r in records]


async def no_sleep(seconds: float) -> None:
    return None


def build(answer: list[Record] | int, engine: AsyncEngine, redis: Redis) -> Ingestor:
    """An ingestor whose API answers with these records, or with this HTTP status."""

    def handler(request: httpx.Request) -> httpx.Response:
        if isinstance(answer, int):
            return httpx.Response(answer)
        return httpx.Response(200, json=answer)

    http = httpx.AsyncClient(
        base_url="https://carris.test/v2", transport=httpx.MockTransport(handler)
    )
    return Ingestor(CarrisClient(http, sleep=no_sleep), Repository(engine), Snapshot(redis))


async def count(engine: AsyncEngine, sql: str) -> int:
    async with engine.connect() as connection:
        return int((await connection.execute(text(sql))).scalar_one())


async def test_migration_creates_hypertables_and_policies(engine: AsyncEngine) -> None:
    hypertables = "SELECT count(*) FROM timescaledb_information.hypertables"
    jobs = (
        "SELECT count(*) FROM timescaledb_information.jobs "
        "WHERE hypertable_name IN ('vehicle_position', 'ingest_run')"
    )

    # Two here, plus stop_passage and the two tables behind the delay aggregates.
    assert await count(engine, hypertables) >= 3
    assert await count(engine, jobs) == 3


async def test_stores_positions_once_even_after_a_restart(
    engine: AsyncEngine, redis: Redis, vehicle_records: list[Record]
) -> None:
    broken: dict[str, JsonValue] = {"id": "broken"}
    payload = [*current(vehicle_records), broken]

    first = await build(payload, engine, redis).run_once()
    # A new ingestor has no memory: the unique key must absorb the repeats.
    second = await build(payload, engine, redis).run_once()

    assert (first.status, first.n_records) == ("ok", len(vehicle_records))
    assert (second.status, second.n_records) == ("ok", 0)
    assert await count(engine, "SELECT count(*) FROM vehicle_position") == len(vehicle_records)
    assert await count(engine, "SELECT count(*) FROM ingest_run") == 2
    record = vehicle_records[0]
    query = text(
        "SELECT ST_Y(location), ST_X(location), ST_SRID(location), occupancy "
        "FROM vehicle_position WHERE vehicle_id = :id"
    )
    async with engine.connect() as connection:
        row = (await connection.execute(query, {"id": record["id"]})).one()
    assert tuple(row) == (record["lat"], record["lon"], 4326, None)


async def test_writes_the_snapshot_and_publishes_changes(
    engine: AsyncEngine, redis: Redis, vehicle_records: list[Record]
) -> None:
    records = current(vehicle_records)
    async with redis.pubsub() as subscriber:
        await subscriber.subscribe(CHANNEL)
        await subscriber.get_message(timeout=5)  # subscription confirmation

        await build(records, engine, redis).run_once()
        message = await subscriber.get_message(timeout=5)

    newest = max(records, key=lambda r: int(str(r["timestamp"])))
    key = KEY_PREFIX + str(newest["id"])
    state = await redis.hgetall(key)
    assert state["line_id"] == newest["line_id"]
    assert float(state["speed_kmh"]) == newest["speed"]
    assert str(state["observed_at"]).endswith("Z")
    assert 0 < await redis.ttl(key) <= 121
    assert message is not None
    assert newest["id"] in {v["vehicle_id"] for v in json.loads(message["data"])}


async def test_upstream_down_leaves_a_trace_and_no_positions(
    engine: AsyncEngine, redis: Redis
) -> None:
    run = await build(503, engine, redis).run_once()

    assert run.status == "error"
    assert await count(engine, "SELECT count(*) FROM vehicle_position") == 0
    assert await count(engine, "SELECT count(*) FROM ingest_run WHERE status = 'error'") == 1
    assert await redis.dbsize() == 0
