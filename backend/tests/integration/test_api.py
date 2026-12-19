from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta

import pytest
from helpers import FIXTURES, Record, moved
from httpx import ASGITransport, AsyncClient
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine

from pontual.api.app import create_app
from pontual.carris.models import parse_vehicles
from pontual.config import ApiSettings
from pontual.db.repository import Repository, RunRecord
from pontual.gtfs.load import load_feed
from pontual.ingestor.snapshot import Snapshot

# A Saturday with service in the fixture.
NOON = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)


@asynccontextmanager
async def api(
    database_url: str, redis_url: str, now: datetime = NOON, limit: int = 1000
) -> AsyncIterator[AsyncClient]:
    settings = ApiSettings(
        database_url=database_url, redis_url=redis_url, rate_limit_per_minute=limit
    )
    app = create_app(settings, now=lambda: now)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        yield client


@pytest.fixture
async def client(
    engine: AsyncEngine, redis: Redis, migrated_url: str, redis_url: str
) -> AsyncIterator[AsyncClient]:
    await load_feed(migrated_url, FIXTURES / "gtfs.zip", "a", NOON)
    async with api(migrated_url, redis_url) as client:
        yield client


async def test_lines_are_cached(client: AsyncClient) -> None:
    response = await client.get("/api/v1/lines")

    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    ids = [line["id"] for line in response.json()]
    assert ids == sorted(ids)
    assert "1253" in ids
    assert response.json()[0]["color"].startswith("#")
    again = await client.get("/api/v1/lines", headers={"If-None-Match": response.headers["etag"]})
    assert (again.status_code, again.content) == (304, b"")


async def test_line_detail(client: AsyncClient) -> None:
    body = (await client.get("/api/v1/lines/1253")).json()

    pattern = next(p for p in body["patterns"] if p["id"] == "[0YAF4][LA77N]1253_0_3")
    assert pattern["headsign"] == "Sintra (Estação)"
    assert pattern["shape"]["type"] == "LineString"
    lon, lat = pattern["shape"]["coordinates"][0]
    assert -10 < lon < -8
    assert 38 < lat < 40
    sequences = [stop["sequence"] for stop in pattern["stops"]]
    assert sequences == sorted(sequences)
    assert len(sequences) > 1


async def test_patterns_without_upcoming_trips_are_hidden(
    client: AsyncClient, migrated_url: str, redis_url: str
) -> None:
    async with api(migrated_url, redis_url, now=NOON + timedelta(days=400)) as later:
        body = (await later.get("/api/v1/lines/1253")).json()

    assert body["patterns"] == []


async def test_unknown_resources(client: AsyncClient) -> None:
    for path in ("/api/v1/lines/0000", "/api/v1/stops/999999", "/api/v1/stops/999999/arrivals"):
        response = await client.get(path)
        assert response.status_code == 404
        assert response.headers["content-type"] == "application/problem+json"


async def test_search_stops_by_name_and_area(client: AsyncClient) -> None:
    by_name = (await client.get("/api/v1/stops", params={"q": "fabrica"})).json()
    by_area = (
        await client.get("/api/v1/stops", params={"bbox": "-8.958,38.699,-8.956,38.700"})
    ).json()
    wildcard = (await client.get("/api/v1/stops", params={"q": "%%"})).json()
    limited = (await client.get("/api/v1/stops", params={"q": "de", "limit": 2})).json()

    assert "100005" in [stop["id"] for stop in by_name]
    assert "100005" in [stop["id"] for stop in by_area]
    assert wildcard == []
    assert len(limited) == 2
    assert (await client.get("/api/v1/stops")).status_code == 422
    invalid = await client.get("/api/v1/stops", params={"q": "a"})
    assert invalid.status_code == 422
    assert invalid.headers["content-type"] == "application/problem+json"
    assert "query.q" in invalid.json()["detail"]


async def test_stop_by_current_or_old_id(client: AsyncClient) -> None:
    new = (await client.get("/api/v1/stops/310009")).json()
    old = (await client.get("/api/v1/stops/010009")).json()

    assert old == new
    assert new["id"] == "310009"
    assert new["lines"]


async def test_arrivals_are_the_next_scheduled_ones(client: AsyncClient) -> None:
    stops = (await client.get("/api/v1/lines/4600")).json()["patterns"][0]["stops"]
    body = (
        await client.get(f"/api/v1/stops/{stops[0]['id']}/arrivals", params={"limit": 5})
    ).json()

    times = [datetime.fromisoformat(a["scheduled_arrival"]) for a in body["arrivals"]]
    assert times
    assert len(times) <= 5
    assert times == sorted(times)
    assert times[0] >= NOON


async def test_arrivals_after_midnight_belong_to_the_previous_day(
    client: AsyncClient, engine: AsyncEngine, migrated_url: str, redis_url: str
) -> None:
    from sqlalchemy import text

    query = text(
        "SELECT st.stop_id, st.trip_id, st.scheduled_arrival, min(c.date) AS day "
        "FROM stop_time st JOIN trip t ON t.id = st.trip_id "
        "JOIN calendar_date c ON c.service_id = t.service_id "
        "WHERE st.scheduled_arrival > 86400 GROUP BY 1, 2, 3 LIMIT 1"
    )
    async with engine.connect() as connection:
        stop_id, trip_id, after, day = (await connection.execute(query)).one()
    midnight = datetime(day.year, day.month, day.day, tzinfo=UTC)
    scheduled = midnight + timedelta(seconds=after)

    async with api(migrated_url, redis_url, now=scheduled - timedelta(minutes=1)) as night:
        body = (await night.get(f"/api/v1/stops/{stop_id}/arrivals")).json()

    first = body["arrivals"][0]
    assert first["trip_id"] == trip_id
    assert datetime.fromisoformat(first["scheduled_arrival"]) == scheduled


async def test_vehicles_status_and_readiness(
    engine: AsyncEngine,
    redis: Redis,
    migrated_url: str,
    redis_url: str,
    vehicle_records: list[Record],
    fixture_now: datetime,
) -> None:
    await load_feed(migrated_url, FIXTURES / "gtfs.zip", "a", NOON)
    now = datetime.now(UTC)
    shift = int((now - fixture_now).total_seconds() * 1000)
    vehicles, _ = parse_vehicles([moved(r, shift) for r in vehicle_records], now)
    await Snapshot(redis).update(vehicles)

    async with api(migrated_url, redis_url, now=now) as client:
        assert (await client.get("/readyz")).status_code == 503
        await Repository(engine).record_run(RunRecord(now, "vehicles", "ok", 1, 1))
        every = await client.get("/api/v1/vehicles")
        one_line = (await client.get("/api/v1/vehicles", params={"line_id": "4600"})).json()
        status = (await client.get("/api/v1/status")).json()
        ready = await client.get("/readyz")
        metrics = (await client.get("/metrics")).text

    body = every.json()
    assert every.headers["cache-control"] == "public, max-age=5"
    assert len(body["vehicles"]) == len(vehicles)
    assert 0 <= body["data_age_s"] <= 5
    assert {v["line_id"] for v in one_line["vehicles"]} == {"4600"}
    assert any(v["headsign"] for v in one_line["vehicles"])
    assert status["active_vehicles"] == len(vehicles)
    assert status["gtfs"]["sha256"] == "a"
    assert status["data_age_s"] == 0
    assert ready.json() == {"status": "ok"}
    assert 'route="/api/v1/vehicles"' in metrics


async def test_without_vehicles_the_age_comes_from_the_last_ingestion(
    client: AsyncClient, engine: AsyncEngine
) -> None:
    assert (await client.get("/api/v1/vehicles")).json()["data_age_s"] is None

    run = RunRecord(NOON - timedelta(minutes=10), "vehicles", "ok", 1, 1)
    await Repository(engine).record_run(run)

    assert (await client.get("/api/v1/vehicles")).json()["data_age_s"] == 600


async def test_rate_limit(
    engine: AsyncEngine, redis: Redis, migrated_url: str, redis_url: str
) -> None:
    async with api(migrated_url, redis_url, limit=2) as client:
        codes = [(await client.get("/api/v1/status")).status_code for _ in range(3)]
        last = await client.get("/api/v1/status")
        health = await client.get("/healthz")

    # The three requests may straddle two one-minute windows.
    assert codes[:2] == [200, 200]
    assert last.status_code == 429
    assert int(last.headers["retry-after"]) >= 1
    assert health.status_code == 200
