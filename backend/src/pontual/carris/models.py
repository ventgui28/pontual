"""Models of the Carris Metropolitana v2 responses (see docs/carris-api.md)."""

import hashlib
import re
from collections.abc import Sequence
from dataclasses import dataclass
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


class _ArrivalRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    trip_id: str = Field(min_length=1)
    # Unix time in seconds.
    estimated_arrival_unix: int | None = Field(default=None, gt=0, lt=_YEAR_2100_MS // 1000)
    observed_arrival_unix: int | None = None


@dataclass(frozen=True)
class Estimate:
    """What the operator says about one trip at one stop."""

    estimated: datetime | None
    # The bus has already been seen at the stop.
    passed: bool


def parse_estimates(payload: Sequence[JsonValue]) -> dict[str, Estimate]:
    """By trip identifier, which matches the GTFS. Invalid records are skipped."""
    found: dict[str, Estimate] = {}
    for record in payload:
        try:
            arrival = _ArrivalRecord.model_validate(record)
        except ValidationError:
            continue
        unix = arrival.estimated_arrival_unix
        known = found.get(arrival.trip_id)
        # The same trip can come under two stop IDs: keep the record that says something.
        if known and unix is None and arrival.observed_arrival_unix is None:
            continue
        found[arrival.trip_id] = Estimate(
            None if unix is None else datetime.fromtimestamp(unix, tz=UTC),
            passed=arrival.observed_arrival_unix is not None,
        )
    return found


class _Translation(BaseModel):
    language: str | None = None
    text: str


class _Translated(BaseModel):
    translation: list[_Translation] = []

    @property
    def portuguese(self) -> str:
        texts = [t.text for t in self.translation if t.language == "pt"]
        return (texts or [t.text for t in self.translation] or [""])[0]


class _Period(BaseModel):
    start: int | None = None
    end: int | None = None


class _Entity(BaseModel):
    route_id: str | None = None
    stop_id: str | None = None


class _AlertRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")

    header_text: _Translated
    description_text: _Translated | None = None
    effect: str | None = None
    active_period: list[_Period] = []
    informed_entity: list[_Entity] = []


@dataclass(frozen=True)
class Alert:
    """A GTFS-RT service alert, reduced to what the app shows."""

    id: str
    header: str
    description: str
    effect: str | None
    line_ids: tuple[str, ...]
    stop_ids: tuple[str, ...]
    # (start, end) in Unix seconds; None is open-ended.
    periods: tuple[tuple[int | None, int | None], ...]

    def active(self, now: datetime) -> bool:
        moment = now.timestamp()
        return not self.periods or any(
            (start is None or start <= moment) and (end is None or moment <= end)
            for start, end in self.periods
        )


# "[BNA17]2537_0" is line 2537.
_LINE_OF_ROUTE = re.compile(r"^(?:\[[^\]]*\])*([^_\[\]]+)")


def parse_alerts(payload: Sequence[JsonValue]) -> list[Alert]:
    """Invalid records and records without a title are skipped."""
    found: list[Alert] = []
    for record in payload:
        try:
            alert = _AlertRecord.model_validate(record)
        except ValidationError:
            continue
        header = alert.header_text.portuguese
        if not header:
            continue
        lines = {
            match[1]
            for e in alert.informed_entity
            if e.route_id and (match := _LINE_OF_ROUTE.match(e.route_id))
        }
        periods = tuple((p.start, p.end) for p in alert.active_period)
        found.append(
            Alert(
                id=hashlib.sha256(f"{header}{periods}".encode()).hexdigest()[:16],
                header=header,
                description=alert.description_text.portuguese if alert.description_text else "",
                effect=alert.effect,
                line_ids=tuple(sorted(lines)),
                stop_ids=tuple(sorted({e.stop_id for e in alert.informed_entity if e.stop_id})),
                periods=periods,
            )
        )
    return found
