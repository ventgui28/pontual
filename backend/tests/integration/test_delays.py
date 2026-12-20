"""The delay worker and the statistics, against a real database."""

from datetime import UTC, datetime, timedelta

import pytest
from helpers import FIXTURES
from httpx import ASGITransport, AsyncClient, MockTransport, Response
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from pontual.api.app import create_app
from pontual.config import ApiSettings
from pontual.delays import worker
from pontual.gtfs.load import load_feed
from pontual.gtfs.service_day import lisbon_date, service_day_start

NOON = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)

# A trip of the fixture that runs on the day of NOON, with its scheduled start.
_TRIP = text(
    """
    SELECT t.id, t.pattern_id, p.line_id, min(st.scheduled_arrival) AS starts
    FROM trip t
    JOIN pattern p ON p.id = t.pattern_id
    JOIN calendar_date c ON c.service_id = t.service_id AND c.date = :day
    JOIN stop_time st ON st.trip_id = t.id
    GROUP BY t.id, t.pattern_id, p.line_id
    HAVING min(st.scheduled_arrival) BETWEEN 21600 AND 72000
    ORDER BY t.id LIMIT 1
    """
)
# Positions placed on the shape itself, at the distance of each stop, on time plus a delay.
_RIDE = text(
    """
    INSERT INTO vehicle_position (vehicle_id, observed_at, trip_id, location)
    SELECT 'v1',
        CAST(:start AS timestamptz) + make_interval(secs => st.scheduled_arrival + :delay),
        st.trip_id,
        ST_Transform(ST_LineInterpolatePoint(ST_Transform(p.shape, 3763),
            LEAST(1, (ps.dist_traveled_m + 5) / ST_Length(ST_Transform(p.shape, 3763)))), 4326)
    FROM stop_time st
    JOIN trip t ON t.id = st.trip_id
    JOIN pattern p ON p.id = t.pattern_id
    JOIN pattern_stop ps ON ps.pattern_id = p.id AND ps.sequence = st.sequence
    WHERE st.trip_id = :trip AND st.sequence <= 6
    ON CONFLICT DO NOTHING
    """
)


@pytest.fixture
async def ride(engine: AsyncEngine, redis: Redis, migrated_url: str) -> datetime:
    """One trip running two minutes late; returns a moment just after it."""
    await load_feed(migrated_url, FIXTURES / "gtfs.zip", "a", NOON)
    day = lisbon_date(NOON)
    start = service_day_start(day)
    async with engine.begin() as connection:
        trip = (await connection.execute(_TRIP, {"day": day})).one()
        await connection.execute(_RIDE, {"start": start, "delay": 120, "trip": trip.id})
        newest: datetime = (
            await connection.execute(text("SELECT max(observed_at) FROM vehicle_position"))
        ).scalar_one()
    return newest + timedelta(seconds=1)


async def test_passages_are_stored_once_with_their_delay(
    engine: AsyncEngine, ride: datetime
) -> None:
    # The window only reaches back ten minutes, so widen it to take the whole ride in.
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(worker, "WINDOW", timedelta(hours=1))
        first = await worker.run_once(engine, ride)
        again = await worker.run_once(engine, ride)

    async with engine.connect() as connection:
        delays = (
            await connection.execute(text("SELECT delay_s FROM stop_passage ORDER BY sequence"))
        ).scalars()
        stored = list(delays)
    assert first >= 3
    assert again == 0
    assert len(stored) == first
    # Between stops the time is interpolated, so allow for the shape of the timetable.
    assert all(60 <= delay <= 240 for delay in stored[1:])


async def test_statistics_need_enough_passages(
    engine: AsyncEngine, ride: datetime, migrated_url: str, redis_url: str
) -> None:
    scheduled = NOON - timedelta(hours=2)
    insert = text(
        "INSERT INTO stop_passage VALUES (:at, :at, :trip, 1, :stop, :line, 'v', :delay, 'x')"
    )
    async with engine.begin() as connection:
        stop = (await connection.execute(text("SELECT id FROM stop LIMIT 1"))).scalar_one()
        for index in range(30):
            line, delay = ("1", 600 if index < 10 else 0) if index < 25 else ("2", 0)
            await connection.execute(
                insert,
                {
                    "at": scheduled,
                    "trip": f"t{index}",
                    "stop": stop,
                    "line": line,
                    "delay": delay,
                },
            )

    settings = ApiSettings(database_url=migrated_url, redis_url=redis_url)
    offline = MockTransport(lambda _: Response(503))
    app = create_app(settings, now=lambda: NOON, transport=offline)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client,
    ):
        lines = (await client.get("/api/v1/stats/lines")).json()
        hours = (await client.get("/api/v1/stats/lines/1/hourly")).json()
        at_stop = (await client.get(f"/api/v1/stats/stops/{stop}/hourly")).json()
        days = (await client.get("/api/v1/stats/days")).json()
        all_hours = (await client.get("/api/v1/stats/hours")).json()
        towns = (await client.get("/api/v1/stats/municipalities")).json()
        wrong = await client.get("/api/v1/stats/lines", params={"from": "2030-01-01"})

    # Line 2 has only 5 passages.
    assert lines["rows"] == [{"key": "1", "n": 25, "avg_delay_s": 240, "pct_on_time": 60.0}]
    assert (lines["passages"], lines["min_samples"]) == (30, 20)
    assert [row["key"] for row in hours["rows"]] == ["10"]
    assert at_stop["rows"][0]["n"] == 30
    assert days["rows"][0]["key"] == "2026-12-19"
    assert all_hours["rows"][0]["n"] == 30
    assert towns["passages"] == 30
    assert wrong.status_code == 422
