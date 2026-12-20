"""Asynchronous client for the Carris Metropolitana API with retries and a circuit breaker."""

import asyncio
import logging
import random
import time
from collections.abc import Awaitable, Callable

import httpx
from pydantic import JsonValue, TypeAdapter, ValidationError

from pontual.observability.metrics import UPSTREAM_ERRORS

logger = logging.getLogger(__name__)

TIMEOUT = httpx.Timeout(10.0, connect=5.0)
MAX_BACKOFF_S = 60.0
_PAYLOAD: TypeAdapter[list[JsonValue]] = TypeAdapter(list[JsonValue])

Sleep = Callable[[float], Awaitable[object]]
Clock = Callable[[], float]


class UpstreamError(Exception):
    """The external API could not provide a usable response."""


class CircuitOpenError(UpstreamError):
    """No request was made because the API has been failing."""


class CircuitBreaker:
    """Opens after `threshold` consecutive failures; lets one trial through after `reset_s`."""

    def __init__(
        self, threshold: int = 5, reset_s: float = 60.0, clock: Clock = time.monotonic
    ) -> None:
        self._threshold = threshold
        self._reset_s = reset_s
        self._clock = clock
        self._failures = 0
        self._opened_at: float | None = None

    @property
    def is_open(self) -> bool:
        return self._opened_at is not None and self._clock() - self._opened_at < self._reset_s

    def record_success(self) -> None:
        self._failures = 0
        self._opened_at = None

    def record_failure(self) -> None:
        self._failures += 1
        if self._failures >= self._threshold:
            self._opened_at = self._clock()


def backoff_delay(attempt: int, rng: random.Random, base_s: float = 1.0) -> float:
    """Exponential backoff with full jitter; `attempt` starts at 0."""
    return rng.uniform(0, min(MAX_BACKOFF_S, base_s * 2**attempt))


def _retry_after(response: httpx.Response) -> float | None:
    try:
        seconds = float(response.headers["Retry-After"])
    except (KeyError, ValueError):
        return None
    return min(MAX_BACKOFF_S, max(0.0, seconds))


class CarrisClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        max_attempts: int = 3,
        breaker: CircuitBreaker | None = None,
        sleep: Sleep = asyncio.sleep,
        rng: random.Random | None = None,
    ) -> None:
        self._http = http
        self._max_attempts = max_attempts
        self._breaker = breaker or CircuitBreaker()
        self._sleep = sleep
        self._rng = rng or random.Random()  # noqa: S311 - jitter, not cryptography

    @staticmethod
    def create_http(
        base_url: str, user_agent: str, *, timeout: httpx.Timeout = TIMEOUT
    ) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=base_url, headers={"User-Agent": user_agent}, timeout=timeout
        )

    async def fetch_vehicles(self) -> list[JsonValue]:
        return await self.fetch_list("vehicles")

    async def fetch_list(self, path: str) -> list[JsonValue]:
        """A JSON list from the API, behind the circuit breaker."""
        if self._breaker.is_open:
            UPSTREAM_ERRORS.labels(kind="circuit_open").inc()
            raise CircuitOpenError("circuit breaker is open")
        try:
            payload = await self._get_list(path)
        except UpstreamError:
            self._breaker.record_failure()
            raise
        self._breaker.record_success()
        return payload

    async def _get_list(self, path: str) -> list[JsonValue]:
        detail = "no attempt made"
        for attempt in range(self._max_attempts):
            retry_after: float | None = None
            try:
                response = await self._http.get(path)
            except httpx.TimeoutException as error:
                kind, detail = "timeout", repr(error)
            except httpx.HTTPError as error:
                kind, detail = "network", repr(error)
            else:
                if response.is_success:
                    try:
                        return _PAYLOAD.validate_json(response.content)
                    except ValidationError as error:
                        UPSTREAM_ERRORS.labels(kind="invalid_response").inc()
                        raise UpstreamError("response is not a JSON list") from error
                kind, detail = f"http_{response.status_code}", f"HTTP {response.status_code}"
                if response.status_code != 429 and not response.is_server_error:
                    UPSTREAM_ERRORS.labels(kind=kind).inc()
                    raise UpstreamError(detail)
                retry_after = _retry_after(response)

            UPSTREAM_ERRORS.labels(kind=kind).inc()
            logger.warning("request to %s failed (attempt %d): %s", path, attempt + 1, detail)
            if attempt + 1 < self._max_attempts:
                delay = retry_after
                if delay is None:
                    delay = backoff_delay(attempt, self._rng)
                await self._sleep(delay)
        raise UpstreamError(detail)
