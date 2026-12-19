"""The ingestion loop: fetch, validate, deduplicate, store, publish."""

import asyncio
import logging
import time
from collections.abc import Callable, Sequence
from contextlib import suppress
from datetime import UTC, datetime
from typing import Protocol

from pydantic import JsonValue

from pontual.carris.client import UpstreamError
from pontual.carris.models import Vehicle, parse_vehicles
from pontual.db.repository import RunRecord
from pontual.ingestor.dedupe import Deduplicator
from pontual.observability.metrics import INGEST_DURATION, INGEST_RECORDS, LAST_INGEST

logger = logging.getLogger(__name__)

SOURCE = "vehicles"


class VehicleSource(Protocol):
    async def fetch_vehicles(self) -> list[JsonValue]: ...


class PositionStore(Protocol):
    async def insert_positions(self, vehicles: Sequence[Vehicle]) -> int: ...

    async def record_run(self, run: RunRecord) -> None: ...


class LiveState(Protocol):
    async def update(self, vehicles: Sequence[Vehicle]) -> None: ...


def utcnow() -> datetime:
    return datetime.now(UTC)


class Ingestor:
    def __init__(
        self,
        source: VehicleSource,
        store: PositionStore,
        live: LiveState,
        *,
        now: Callable[[], datetime] = utcnow,
    ) -> None:
        self._source = source
        self._store = store
        self._live = live
        self._now = now
        self.dedupe = Deduplicator()

    async def run_once(self) -> RunRecord:
        """Run one cycle. Failures of the API, database or Redis are reported, never raised."""
        started_at = self._now()
        start = time.monotonic()
        inserted = 0
        errors: list[str] = []
        try:
            payload = await self._source.fetch_vehicles()
        except UpstreamError as error:
            errors.append(f"upstream: {error}")
        else:
            inserted = await self._process(payload, errors)

        duration = time.monotonic() - start
        INGEST_DURATION.observe(duration)
        if not errors:
            LAST_INGEST.set(self._now().timestamp())
        run = RunRecord(
            started_at=started_at,
            source=SOURCE,
            status="error" if errors else "ok",
            n_records=inserted,
            duration_ms=round(duration * 1000),
            error="; ".join(errors)[:500] or None,
        )
        try:
            await self._store.record_run(run)
        except Exception:
            logger.exception("could not record the ingestion run")
        return run

    async def _process(self, payload: list[JsonValue], errors: list[str]) -> int:
        vehicles, invalid = parse_vehicles(payload, self._now())
        INGEST_RECORDS.labels(result="invalid").inc(invalid)
        changed, newer = self.dedupe.split(vehicles)

        inserted = 0
        try:
            inserted = await self._store.insert_positions(changed)
        except Exception as error:
            logger.exception("could not store positions")
            errors.append(f"database: {type(error).__name__}")
        else:
            INGEST_RECORDS.labels(result="inserted").inc(inserted)
            INGEST_RECORDS.labels(result="duplicate").inc(len(vehicles) - inserted)

        # The live map keeps working when the database is down, and vice versa.
        try:
            await self._live.update(newer)
        except Exception as error:
            logger.exception("could not update Redis")
            errors.append(f"redis: {type(error).__name__}")

        # Anything not stored in both places is retried on the next cycle.
        if not errors:
            self.dedupe.commit(changed, self._now())
        return inserted

    async def run(
        self, interval_s: float, stop: asyncio.Event, duration_s: float | None = None
    ) -> None:
        """Poll every `interval_s` until `stop` is set or `duration_s` has passed."""
        deadline = None if duration_s is None else time.monotonic() + duration_s
        while not stop.is_set():
            start = time.monotonic()
            run = await self.run_once()
            logger.info(
                "ingestion %s: %d rows in %d ms%s",
                run.status,
                run.n_records,
                run.duration_ms,
                f" ({run.error})" if run.error else "",
            )
            next_start = start + interval_s
            if deadline is not None and next_start >= deadline:
                return
            with suppress(TimeoutError):
                await asyncio.wait_for(stop.wait(), max(0.0, next_start - time.monotonic()))
