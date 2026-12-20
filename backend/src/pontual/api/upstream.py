"""Live data asked of the Carris Metropolitana API on demand, cached in Redis.

The cache is what keeps the load on their servers independent of how many people use the app.
"""

import json
from urllib.parse import quote

from pydantic import JsonValue, TypeAdapter
from redis.asyncio import Redis

from pontual.carris.client import CarrisClient, UpstreamError

ESTIMATES_TTL_S = 20
ALERTS_TTL_S = 120
# A failure is remembered too, so that an outage does not become a flood of requests.
FAILURE_TTL_S = 10
_PREFIX = "upstream:"
_LIST: TypeAdapter[list[JsonValue]] = TypeAdapter(list[JsonValue])


class Upstream:
    def __init__(self, client: CarrisClient, redis: Redis) -> None:
        self._client = client
        self._redis = redis

    async def arrivals(self, stop_id: str) -> list[JsonValue] | None:
        """None when the source cannot be reached."""
        return await self._cached(f"arrivals/by_stop/{quote(stop_id, safe='')}", ESTIMATES_TTL_S)

    async def alerts(self) -> list[JsonValue] | None:
        return await self._cached("alerts", ALERTS_TTL_S)

    async def _cached(self, path: str, ttl_s: int) -> list[JsonValue] | None:
        key = f"{_PREFIX}{path}"
        stored = await self._redis.get(key)
        if stored is not None:
            return _LIST.validate_json(stored) if stored else None
        try:
            payload = await self._client.fetch_list(path)
        except UpstreamError:
            await self._redis.set(key, "", ex=FAILURE_TTL_S)
            return None
        await self._redis.set(key, json.dumps(payload), ex=ttl_s)
        return payload
