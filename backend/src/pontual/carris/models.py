"""Models of the Carris Metropolitana v2 responses (see docs/carris-api.md)."""

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from pydantic import BaseModel, ConfigDict, Field, JsonValue, ValidationError

MAX_AGE = timedelta(hours=1)
MAX_FUTURE = timedelta(minutes=5)
_NO_OCCUPANCY = "NO_DATA_AVAILABLE"
_YEAR_2100_MS = 4_102_444_800_000


class Vehicle(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True, allow_inf_nan=False)

    id: str = Field(min_length=1)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    # Unix time in milliseconds.
    timestamp: int = Field(gt=0, lt=_YEAR_2100_MS)
    trip_id: str | None = None
    pattern_id: str | None = None
    line_id: str | None = None
    bearing: float | None = None
    # km/h (inferred from real data).
    speed: float | None = Field(default=None, ge=0)
    occupancy_status: str | None = None

    @property
    def observed_at(self) -> datetime:
        return datetime.fromtimestamp(self.timestamp / 1000, tz=UTC)

    @property
    def occupancy(self) -> str | None:
        return None if self.occupancy_status == _NO_OCCUPANCY else self.occupancy_status


def parse_vehicles(payload: Sequence[JsonValue], now: datetime) -> tuple[list[Vehicle], int]:
    """Validate record by record; return the valid vehicles and the number discarded.

    Records older than MAX_AGE or further than MAX_FUTURE ahead of `now` are discarded too.
    """
    vehicles: list[Vehicle] = []
    invalid = 0
    for record in payload:
        try:
            vehicle = Vehicle.model_validate(record)
        except ValidationError:
            invalid += 1
            continue
        if not now - MAX_AGE <= vehicle.observed_at <= now + MAX_FUTURE:
            invalid += 1
            continue
        vehicles.append(vehicle)
    return vehicles, invalid
