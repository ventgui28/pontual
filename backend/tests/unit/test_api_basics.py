from datetime import UTC, date, datetime

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from redis.asyncio import Redis

from pontual.api import problems, ratelimit
from pontual.api.app import create_app
from pontual.api.cache import _matches
from pontual.api.live import age_s
from pontual.api.routers.stops import parse_bbox
from pontual.config import ApiSettings
from pontual.gtfs.service_day import lisbon_date, service_day_start

# Nothing listens here.
DEAD_DB = "postgresql+asyncpg://nobody:x@127.0.0.1:1/none"
DEAD_REDIS = "redis://127.0.0.1:1/0"


def test_service_day_starts_at_midnight_in_lisbon() -> None:
    assert service_day_start(date(2026, 12, 19)) == datetime(2026, 12, 19, tzinfo=UTC)
    assert service_day_start(date(2026, 7, 1)) == datetime(2026, 6, 30, 23, tzinfo=UTC)
    # Clocks go forward: the service day starts an hour before local midnight.
    assert service_day_start(date(2026, 3, 29)) == datetime(2026, 3, 28, 23, tzinfo=UTC)
    assert lisbon_date(datetime(2026, 6, 30, 23, 30, tzinfo=UTC)) == date(2026, 7, 1)


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, False),
        ('"a"', True),
        ('W/"a"', True),
        ('"b", "a"', True),
        ("*", True),
        ('"b"', False),
    ],
)
def test_etag_matching(header: str | None, expected: bool) -> None:
    assert _matches(header, '"a"') is expected


def test_data_age() -> None:
    now = datetime(2026, 12, 19, 12, 0, 30, tzinfo=UTC)

    assert age_s(now, datetime(2026, 12, 19, 12, 0, tzinfo=UTC)) == 30
    # Vehicle clocks can be slightly ahead.
    assert age_s(now, datetime(2026, 12, 19, 12, 1, tzinfo=UTC)) == 0
    assert age_s(now, None) is None


def test_bbox() -> None:
    assert parse_bbox("-9.2,38.7,-9.1,38.8") == (-9.2, 38.7, -9.1, 38.8)


@pytest.mark.parametrize("value", ["", "1,2,3", "a,b,c,d", "1,1,0,2", "0,0,200,1", "nan,0,1,1"])
def test_bad_bbox(value: str) -> None:
    with pytest.raises(problems.ProblemError):
        parse_bbox(value)


async def test_rate_limit_lets_requests_through_when_redis_is_down() -> None:
    redis = Redis.from_url(DEAD_REDIS, socket_connect_timeout=0.2)
    try:
        assert await ratelimit.retry_after(redis, "client", 1) is None
    finally:
        await redis.aclose()


def client_for(app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    return AsyncClient(transport=transport, base_url="http://test")


async def test_errors_are_problem_details_even_without_dependencies() -> None:
    settings = ApiSettings(
        database_url=DEAD_DB, redis_url=DEAD_REDIS, cors_origins="https://pontual.test"
    )
    app = create_app(settings)

    async with app.router.lifespan_context(app), client_for(app) as client:
        missing = await client.get("/api/v1/nothing")
        down = await client.get("/api/v1/lines")
        alive = await client.get("/healthz", headers={"Origin": "https://pontual.test"})
        docs = await client.get("/api/openapi.json")

    assert (missing.status_code, down.status_code) == (404, 503)
    for response in (missing, down):
        assert response.headers["content-type"] == "application/problem+json"
        assert response.json()["status"] == response.status_code
    assert missing.json()["instance"] == "/api/v1/nothing"
    assert alive.json() == {"status": "ok"}
    assert alive.headers["access-control-allow-origin"] == "https://pontual.test"
    assert "/api/v1/lines/{line_id}" in docs.json()["paths"]
