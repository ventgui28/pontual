"""Reads the recent positions and stores the stop passages they show."""

import asyncio
import logging
from collections import defaultdict
from collections.abc import Callable
from contextlib import suppress
from datetime import UTC, datetime, timedelta

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from pontual.db.models import StopPassage
from pontual.delays.passages import Call, Fix, passages, pick_service_day
from pontual.gtfs.service_day import lisbon_date

logger = logging.getLogger(__name__)

INTERVAL_S = 30.0
# Long enough to overlap the previous cycles; storing the same passage twice is harmless.
WINDOW = timedelta(minutes=10)
BATCH = 1000

# Distances are measured in the Portuguese national grid (metres), not in degrees.
_POSITIONS = text(
    """
    WITH recent AS MATERIALIZED (
        SELECT vehicle_id, trip_id, observed_at, ST_Transform(location, 3763) AS point
        FROM vehicle_position
        WHERE observed_at > :since AND trip_id IS NOT NULL
    ),
    used AS MATERIALIZED (
        SELECT p.id, p.line_id, ST_Transform(p.shape, 3763) AS geom
        FROM pattern p
        WHERE p.id IN (
            SELECT t.pattern_id FROM trip t WHERE t.id IN (SELECT trip_id FROM recent))
    )
    SELECT r.vehicle_id, r.trip_id, t.service_id, u.line_id, r.observed_at,
           ST_LineLocatePoint(u.geom, r.point) * ST_Length(u.geom) AS metres
    FROM recent r
    JOIN trip t ON t.id = r.trip_id
    JOIN used u ON u.id = t.pattern_id
    WHERE ST_DWithin(u.geom, r.point, 100)
    """
)

_CALLS = text(
    """
    SELECT st.trip_id, st.sequence, st.stop_id, ps.dist_traveled_m, st.scheduled_arrival
    FROM stop_time st
    JOIN trip t ON t.id = st.trip_id
    JOIN pattern_stop ps ON ps.pattern_id = t.pattern_id
        AND ps.sequence = st.sequence AND ps.stop_id = st.stop_id
    WHERE st.trip_id = ANY(:trips)
        AND ps.dist_traveled_m IS NOT NULL AND st.scheduled_arrival IS NOT NULL
    ORDER BY st.trip_id, st.sequence
    """
)

_DAYS = text(
    """
    SELECT service_id, date FROM calendar_date
    WHERE service_id = ANY(:services) AND date BETWEEN :first AND :last
    """
)


async def _rows(connection: AsyncConnection, now: datetime) -> list[dict[str, object]]:
    positions = (await connection.execute(_POSITIONS, {"since": now - WINDOW})).all()
    if not positions:
        return []
    fixes: defaultdict[tuple[str, str], list[Fix]] = defaultdict(list)
    trips: dict[str, tuple[str, str]] = {}
    for row in positions:
        fixes[row.trip_id, row.vehicle_id].append(Fix(row.observed_at, row.metres))
        trips[row.trip_id] = (row.service_id, row.line_id)

    calls: defaultdict[str, list[Call]] = defaultdict(list)
    scheduled: dict[tuple[str, int], int] = {}
    for row in await connection.execute(_CALLS, {"trips": list(trips)}):
        calls[row.trip_id].append(Call(row.sequence, row.stop_id, row.dist_traveled_m))
        scheduled[row.trip_id, row.sequence] = row.scheduled_arrival

    today = lisbon_date(now)
    days = defaultdict(list)
    values = {
        "services": list({service for service, _ in trips.values()}),
        "first": today - timedelta(days=1),
        "last": today,
    }
    for row in await connection.execute(_DAYS, values):
        days[row.service_id].append(row.date)

    found: dict[tuple[str, int, datetime], dict[str, object]] = {}
    for (trip_id, vehicle_id), seen in fixes.items():
        service_id, line_id = trips[trip_id]
        for call, passed_at, method in passages(seen, calls[trip_id]):
            day = pick_service_day(
                passed_at, scheduled[trip_id, call.sequence], days.get(service_id, [])
            )
            if day is None:
                continue
            scheduled_at = day[1]
            found[trip_id, call.sequence, scheduled_at] = {
                "scheduled_at": scheduled_at,
                "passed_at": passed_at,
                "trip_id": trip_id,
                "sequence": call.sequence,
                "stop_id": call.stop_id,
                "line_id": line_id,
                "vehicle_id": vehicle_id,
                "delay_s": round((passed_at - scheduled_at).total_seconds()),
                "method": method,
            }
    return list(found.values())


async def run_once(engine: AsyncEngine, now: datetime) -> int:
    """Return the number of new passages. The first time seen for a passage is the one kept."""
    insert = pg_insert(StopPassage).on_conflict_do_nothing().returning(StopPassage.sequence)
    async with engine.begin() as connection:
        rows = await _rows(connection, now)
        added = 0
        for start in range(0, len(rows), BATCH):
            result = await connection.execute(insert, rows[start : start + BATCH])
            added += len(result.all())
    return added


async def run(
    engine: AsyncEngine,
    stop: asyncio.Event,
    *,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> None:
    while not stop.is_set():
        try:
            logger.info("stored %d new passages", await run_once(engine, now()))
        except Exception:
            # The database may be restarting; the window covers what was missed.
            logger.exception("could not compute passages")
        with suppress(TimeoutError):
            await asyncio.wait_for(stop.wait(), INTERVAL_S)
