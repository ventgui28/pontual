"""Writes done by the ingestor and the GTFS refresh."""

from collections.abc import Sequence
from dataclasses import asdict, dataclass
from datetime import datetime

from sqlalchemy import bindparam, func, insert, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncEngine

from pontual.carris.models import Vehicle
from pontual.db.models import IngestRun, VehiclePosition

_INSERT_POSITIONS = (
    pg_insert(VehiclePosition)
    .values(location=func.ST_SetSRID(func.ST_MakePoint(bindparam("lon"), bindparam("lat")), 4326))
    .on_conflict_do_nothing()
    .returning(VehiclePosition.vehicle_id)
)


@dataclass(frozen=True)
class RunRecord:
    started_at: datetime
    source: str
    status: str
    n_records: int
    duration_ms: int
    error: str | None = None


class Repository:
    def __init__(self, engine: AsyncEngine) -> None:
        self._engine = engine

    async def insert_positions(self, vehicles: Sequence[Vehicle]) -> int:
        """Insert in one batch, skipping known (vehicle_id, observed_at). Return rows added."""
        if not vehicles:
            return 0
        rows = [
            {
                "vehicle_id": v.id,
                "observed_at": v.observed_at,
                "trip_id": v.trip_id,
                "pattern_id": v.pattern_id,
                "line_id": v.line_id,
                "lon": v.lon,
                "lat": v.lat,
                "bearing": v.bearing,
                "speed": v.speed,
                "occupancy": v.occupancy,
            }
            for v in vehicles
        ]
        async with self._engine.begin() as connection:
            result = await connection.execute(_INSERT_POSITIONS, rows)
            return len(result.all())

    async def record_run(self, run: RunRecord) -> None:
        async with self._engine.begin() as connection:
            await connection.execute(insert(IngestRun).values(**asdict(run)))

    async def last_success(self, source: str) -> datetime | None:
        query = select(func.max(IngestRun.started_at)).where(
            IngestRun.source == source, IngestRun.status == "ok"
        )
        async with self._engine.connect() as connection:
            return (await connection.execute(query)).scalar_one()
