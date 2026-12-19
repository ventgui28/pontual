"""SQLAlchemy models. The schema itself is managed by the Alembic migrations."""

from datetime import datetime
from typing import Any, ClassVar

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import REAL, DateTime, Integer, Text, UniqueConstraint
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
