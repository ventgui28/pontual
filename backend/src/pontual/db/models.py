"""SQLAlchemy models. The schema itself is managed by the Alembic migrations."""

import datetime as dt
from datetime import date, datetime
from typing import Any, ClassVar

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import REAL, DateTime, Identity, Integer, SmallInteger, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    # Any: the annotation is SQLAlchemy's own.
    type_annotation_map: ClassVar[dict[Any, Any]] = {
        datetime: DateTime(timezone=True),
        str: Text,
        float: REAL,
        int: Integer,
    }


class VehiclePosition(Base):
    __tablename__ = "vehicle_position"
    __table_args__ = (UniqueConstraint("vehicle_id", "observed_at"),)

    # The table has no primary key; the ORM needs one, so the unique key stands in.
    vehicle_id: Mapped[str] = mapped_column(primary_key=True)
    observed_at: Mapped[datetime] = mapped_column(primary_key=True)
    trip_id: Mapped[str | None]
    pattern_id: Mapped[str | None]
    line_id: Mapped[str | None]
    location: Mapped[WKBElement] = mapped_column(Geometry("POINT", srid=4326, spatial_index=False))
    bearing: Mapped[float | None]
    speed: Mapped[float | None]
    occupancy: Mapped[str | None]


class IngestRun(Base):
    __tablename__ = "ingest_run"

    started_at: Mapped[datetime] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(primary_key=True)
    status: Mapped[str]
    n_records: Mapped[int]
    duration_ms: Mapped[int]
    error: Mapped[str | None]


class StopPassage(Base):
    """When a trip was seen to pass a stop. One row per trip, stop and day."""

    __tablename__ = "stop_passage"
    __table_args__ = (UniqueConstraint("trip_id", "sequence", "scheduled_at"),)

    trip_id: Mapped[str] = mapped_column(primary_key=True)
    sequence: Mapped[int] = mapped_column(primary_key=True)
    scheduled_at: Mapped[datetime] = mapped_column(primary_key=True)
    passed_at: Mapped[datetime]
    stop_id: Mapped[str]
    line_id: Mapped[str]
    vehicle_id: Mapped[str]
    delay_s: Mapped[int]
    method: Mapped[str]


class GtfsFeed(Base):
    __tablename__ = "gtfs_feed"

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    sha256: Mapped[str]
    downloaded_at: Mapped[datetime]
    valid_from: Mapped[date | None]
    valid_to: Mapped[date | None]


class Line(Base):
    __tablename__ = "line"

    id: Mapped[str] = mapped_column(primary_key=True)
    short_name: Mapped[str]
    long_name: Mapped[str]
    # Hex colours without "#", as in the GTFS.
    color: Mapped[str | None]
    text_color: Mapped[str | None]


class Pattern(Base):
    """One path of a line. The ID is the GTFS shape_id, which is what vehicles report."""

    __tablename__ = "pattern"

    id: Mapped[str] = mapped_column(primary_key=True)
    line_id: Mapped[str]
    direction: Mapped[int | None] = mapped_column(SmallInteger)
    headsign: Mapped[str | None]
    shape: Mapped[WKBElement] = mapped_column(
        Geometry("LINESTRING", srid=4326, spatial_index=False)
    )


class Stop(Base):
    __tablename__ = "stop"

    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    location: Mapped[WKBElement] = mapped_column(Geometry("POINT", srid=4326, spatial_index=False))
    municipality: Mapped[str | None]


class StopAlias(Base):
    """An old stop identifier that vehicles may still report."""

    __tablename__ = "stop_alias"

    alias: Mapped[str] = mapped_column(primary_key=True)
    stop_id: Mapped[str]


class PatternStop(Base):
    __tablename__ = "pattern_stop"

    pattern_id: Mapped[str] = mapped_column(primary_key=True)
    sequence: Mapped[int] = mapped_column(primary_key=True)
    stop_id: Mapped[str]
    dist_traveled_m: Mapped[float | None]


class Trip(Base):
    __tablename__ = "trip"

    id: Mapped[str] = mapped_column(primary_key=True)
    pattern_id: Mapped[str]
    service_id: Mapped[str]


class StopTime(Base):
    __tablename__ = "stop_time"

    trip_id: Mapped[str] = mapped_column(primary_key=True)
    sequence: Mapped[int] = mapped_column(primary_key=True)
    stop_id: Mapped[str]
    # Seconds since the start of the service day; past 24 h for trips after midnight.
    scheduled_arrival: Mapped[int | None]


class CalendarDate(Base):
    __tablename__ = "calendar_date"

    service_id: Mapped[str] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(primary_key=True)
