"""Fixed window rate limit per client address, counted in Redis."""

import logging
import time

from redis.asyncio import Redis
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)

WINDOW_S = 60


async def retry_after(redis: Redis, client: str, limit: int) -> int | None:
    """Count one request. Return the seconds to wait if the client is over the limit."""
    now = int(time.time())
    key = f"ratelimit:{client}:{now // WINDOW_S}"
    try:
        async with redis.pipeline(transaction=True) as pipeline:
            pipeline.incr(key)
            pipeline.expire(key, WINDOW_S)
            count, _ = await pipeline.execute()
    except RedisError:
        # Better to serve without a limit than not to serve.
        logger.warning("rate limit unavailable", exc_info=True)
        return None
    return WINDOW_S - now % WINDOW_S if int(count) > limit else None
