import random

import httpx
import pytest

from pontual.carris.client import (
    CarrisClient,
    CircuitBreaker,
    CircuitOpenError,
    UpstreamError,
    backoff_delay,
)


class Calls:
    """Serve the given outcomes in order (the last one repeats) and record what happened."""

    def __init__(self, *outcomes: httpx.Response | Exception) -> None:
        self.outcomes = list(outcomes)
        self.requests: list[httpx.Request] = []
        self.delays: list[float] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    async def sleep(self, seconds: float) -> None:
        self.delays.append(seconds)

    def client(self, breaker: CircuitBreaker | None = None) -> CarrisClient:
        http = httpx.AsyncClient(
            base_url="https://carris.test/v2",
            headers={"User-Agent": "test-agent"},
            transport=httpx.MockTransport(self.handler),
        )
        return CarrisClient(http, sleep=self.sleep, rng=random.Random(1), breaker=breaker)


async def test_returns_the_list_and_identifies_itself() -> None:
    calls = Calls(httpx.Response(200, json=[{"id": "a"}]))

    assert await calls.client().fetch_vehicles() == [{"id": "a"}]
    assert str(calls.requests[0].url) == "https://carris.test/v2/vehicles"
    assert calls.requests[0].headers["User-Agent"] == "test-agent"


async def test_retries_network_and_server_errors_with_backoff() -> None:
    calls = Calls(httpx.ConnectError("down"), httpx.Response(503), httpx.Response(200, json=[]))

    assert await calls.client().fetch_vehicles() == []
    assert len(calls.requests) == 3
    assert 0 <= calls.delays[0] <= 1
    assert 0 <= calls.delays[1] <= 2


async def test_gives_up_after_the_last_attempt() -> None:
    calls = Calls(httpx.ReadTimeout("slow"))

    with pytest.raises(UpstreamError):
        await calls.client().fetch_vehicles()
    assert len(calls.requests) == 3
    assert len(calls.delays) == 2


@pytest.mark.parametrize(("header", "expected"), [("7", 7.0), ("999", 60.0)])
async def test_honours_retry_after_up_to_the_cap(header: str, expected: float) -> None:
    calls = Calls(
        httpx.Response(429, headers={"Retry-After": header}), httpx.Response(200, json=[])
    )

    await calls.client().fetch_vehicles()

    assert calls.delays == [expected]


@pytest.mark.parametrize(
    "response",
    [httpx.Response(404), httpx.Response(200, text="<html>"), httpx.Response(200, json={})],
)
async def test_does_not_retry_unusable_answers(response: httpx.Response) -> None:
    calls = Calls(response)

    with pytest.raises(UpstreamError):
        await calls.client().fetch_vehicles()
    assert len(calls.requests) == 1


async def test_breaker_stops_calling_a_failing_api_and_recovers() -> None:
    now = 0.0
    breaker = CircuitBreaker(threshold=2, reset_s=60, clock=lambda: now)
    calls = Calls(httpx.Response(404), httpx.Response(404), httpx.Response(200, json=[]))
    client = calls.client(breaker)

    for _ in range(2):
        with pytest.raises(UpstreamError):
            await client.fetch_vehicles()
    with pytest.raises(CircuitOpenError):
        await client.fetch_vehicles()
    assert len(calls.requests) == 2

    now = 61.0
    assert await client.fetch_vehicles() == []
    assert not breaker.is_open


def test_backoff_never_exceeds_sixty_seconds() -> None:
    rng = random.Random(1)

    assert all(0 <= backoff_delay(20, rng) <= 60 for _ in range(100))
