"""In-memory record of what each vehicle last reported."""

from collections.abc import Sequence
from datetime import datetime

from pontual.carris.models import MAX_AGE, Vehicle


class Deduplicator:
    def __init__(self) -> None:
        self._last: dict[str, datetime] = {}
        self._newest: dict[str, datetime] = {}

    def split(self, vehicles: Sequence[Vehicle]) -> tuple[list[Vehicle], list[Vehicle]]:
        """Return (vehicles to store, vehicles that move the current state forward).

        A vehicle is stored when its timestamp changed; it only updates the live
        snapshot when the timestamp is newer, so late data never moves the map back.
        """
        changed = [v for v in vehicles if self._last.get(v.id) != v.observed_at]
        newer = [
            v for v in changed if v.id not in self._newest or v.observed_at > self._newest[v.id]
        ]
        return changed, newer

    def commit(self, vehicles: Sequence[Vehicle], now: datetime) -> None:
        """Remember vehicles once they are safely stored, and forget long gone ones."""
        for vehicle in vehicles:
            self._last[vehicle.id] = vehicle.observed_at
            previous = self._newest.get(vehicle.id, vehicle.observed_at)
            self._newest[vehicle.id] = max(previous, vehicle.observed_at)
        for vehicle_id in [k for k, t in self._newest.items() if t < now - MAX_AGE]:
            del self._newest[vehicle_id]
            self._last.pop(vehicle_id, None)

    def __contains__(self, vehicle_id: object) -> bool:
        return vehicle_id in self._newest
