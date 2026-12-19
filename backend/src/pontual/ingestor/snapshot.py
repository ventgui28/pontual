"""Current vehicle state in Redis."""

import json
import math
from collections.abc import Sequence
from datetime import timedelta

from redis.asyncio import Redis

from pontual.carris.models import Vehicle

KEY_PREFIX = "vehicles:current:"
CHANNEL = "vehicles:updates"
TTL = timedelta(minutes=2)


def vehicle_state(vehicle: Vehicle) -> dict[str, str | float]:
    """Public representation of a vehicle; unknown values are left out."""
    state: dict[str, str | float | None] = {
        "vehicle_id": vehicle.id,
        "line_id": vehicle.line_id,
        "trip_id": vehicle.trip_id,
        "pattern_id": vehicle.pattern_id,
        "lat": vehicle.lat,
        "lon": vehicle.lon,
        "bearing": vehicle.bearing,
        "speed_kmh": vehicle.speed,
        "occupancy": vehicle.occupancy,
        "observed_at": vehicle.observed_at.isoformat().replace("+00:00", "Z"),
    }
    return {key: value for key, value in state.items() if value is not None}


class Snapshot:
    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def update(self, vehicles: Sequence[Vehicle]) -> None:
        """One hash per vehicle, expiring TTL after its observation, plus one notification."""
        if not vehicles:
            return
        states = [vehicle_state(vehicle) for vehicle in vehicles]
        async with self._redis.pipeline(transaction=True) as pipeline:
            for vehicle, state in zip(vehicles, states, strict=True):
                key = KEY_PREFIX + vehicle.id
                # Delete first, so fields that are now unknown do not linger.
                pipeline.delete(key)
                pipeline.hset(key, mapping={k: str(v) for k, v in state.items()})
                pipeline.expireat(key, math.ceil((vehicle.observed_at + TTL).timestamp()))
            pipeline.publish(CHANNEL, json.dumps(states))
            await pipeline.execute()
