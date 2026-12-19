"""Current vehicle positions, written to Redis by the ingestor."""

from datetime import datetime

from redis.asyncio import Redis

from pontual.api import schemas
from pontual.ingestor.snapshot import KEY_PREFIX


async def vehicles(redis: Redis) -> list[schemas.Vehicle]:
    """`redis` must decode responses."""
    keys = [key async for key in redis.scan_iter(match=f"{KEY_PREFIX}*", count=1000)]
    if not keys:
        return []
    async with redis.pipeline(transaction=False) as pipeline:
        for key in keys:
            pipeline.hgetall(key)
        states = await pipeline.execute()
    # A key can expire between the scan and the read; SCAN can also repeat keys.
    found = {s["vehicle_id"]: schemas.Vehicle.model_validate(s) for s in states if s}
    return [found[vehicle_id] for vehicle_id in sorted(found)]


def age_s(now: datetime, moment: datetime | None) -> int | None:
    return None if moment is None else max(0, int((now - moment).total_seconds()))
