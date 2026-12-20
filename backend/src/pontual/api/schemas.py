"""Response bodies of /api/v1."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


class Line(BaseModel):
    id: str
    short_name: str
    long_name: str
    # "#RRGGBB"
    color: str | None
    text_color: str | None


class Stop(BaseModel):
    id: str
    name: str
    lat: float
    lon: float
    municipality: str | None


class PatternStop(Stop):
    sequence: int
    dist_traveled_m: float | None


class LineString(BaseModel):
    type: Literal["LineString"]
    # [longitude, latitude]
    coordinates: list[tuple[float, float]]


class Pattern(BaseModel):
    id: str
    direction: int | None
    headsign: str | None
    shape: LineString
    stops: list[PatternStop]


class LineDetail(Line):
    patterns: list[Pattern]


class StopDetail(Stop):
    lines: list[Line]


class Arrival(BaseModel):
    trip_id: str
    pattern_id: str
    line_id: str
    headsign: str | None
    scheduled_arrival: datetime
    # The operator's estimate; null when it gives none.
    estimated_arrival: datetime | None = None


class Arrivals(BaseModel):
    generated_at: datetime
    stop_id: str
    arrivals: list[Arrival]
    # False when the source of the estimates could not be reached.
    estimates_available: bool


class StatRow(BaseModel):
    # A line, an hour ("08"), a date or a municipality, depending on the endpoint.
    key: str
    n: int
    avg_delay_s: int
    pct_on_time: float


class Stats(BaseModel):
    first: date
    last: date
    # Groups with fewer passages are not listed.
    min_samples: int
    # All passages of the period, listed or not.
    passages: int
    rows: list[StatRow]


class Alert(BaseModel):
    id: str
    header: str
    description: str
    # GTFS-RT effect, such as "DETOUR".
    effect: str | None
    line_ids: list[str]
    stop_ids: list[str]


class Alerts(BaseModel):
    # False when the source could not be reached: no alerts then means nothing.
    available: bool
    alerts: list[Alert]


class Vehicle(BaseModel):
    vehicle_id: str
    line_id: str | None = None
    trip_id: str | None = None
    pattern_id: str | None = None
    headsign: str | None = None
    lat: float
    lon: float
    bearing: float | None = None
    speed_kmh: float | None = None
    occupancy: str | None = None
    observed_at: datetime


class Vehicles(BaseModel):
    generated_at: datetime
    # Age of the newest position; null when there has never been one.
    data_age_s: int | None
    vehicles: list[Vehicle]


class Feed(BaseModel):
    sha256: str
    downloaded_at: datetime
    valid_from: date | None
    valid_to: date | None


class Status(BaseModel):
    last_ingest_at: datetime | None
    data_age_s: int | None
    active_vehicles: int
    gtfs: Feed | None
