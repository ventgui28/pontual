"""Download the GTFS and load it when it changed, now and then every day at 03:30 in Lisbon."""

import asyncio
import hashlib
import logging
import tempfile
import time
from collections.abc import Awaitable, Callable
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Protocol
from zoneinfo import ZoneInfo

import httpx

from pontual.db.repository import RunRecord
from pontual.gtfs.load import LoadResult, load_feed

logger = logging.getLogger(__name__)

SOURCE = "gtfs"
LISBON = ZoneInfo("Europe/Lisbon")
DAILY_AT = (3, 30)
MAX_AGE = timedelta(hours=24)
RETRY_AFTER = timedelta(minutes=15)
DOWNLOAD_TIMEOUT = httpx.Timeout(120.0, connect=10.0)


class RunStore(Protocol):
    async def record_run(self, run: RunRecord) -> None: ...

    async def last_success(self, source: str) -> datetime | None: ...


Refresh = Callable[[], Awaitable[LoadResult]]


async def download(http: httpx.AsyncClient, target: Path) -> str:
    """Stream the zip to `target` and return its SHA-256."""
    digest = hashlib.sha256()
    async with http.stream("GET", "gtfs", follow_redirects=True) as response:
        response.raise_for_status()
        with target.open("wb") as out:
            async for chunk in response.aiter_bytes():
                digest.update(chunk)
                out.write(chunk)
    return digest.hexdigest()


async def refresh(http: httpx.AsyncClient, database_url: str) -> LoadResult:
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "gtfs.zip"
        sha256 = await download(http, path)
        # Parsing is CPU bound: a thread with its own loop keeps vehicle polling on time.
        return await asyncio.to_thread(
            lambda: asyncio.run(load_feed(database_url, path, sha256, datetime.now(UTC)))
        )


async def run_once(job: Refresh, store: RunStore) -> bool:
    """Run one refresh and record it. Failures are logged and recorded, never raised."""
    started_at = datetime.now(UTC)
    start = time.monotonic()
    result = LoadResult(changed=False)
    error: str | None = None
    try:
        result = await job()
    except Exception as failure:
        logger.exception("could not refresh the GTFS")
        error = f"{type(failure).__name__}: {failure}"[:500]
    else:
        logger.info(
            "GTFS %s", f"loaded ({result.stop_times} stop times)" if result.changed else "unchanged"
        )
    run = RunRecord(
        started_at=started_at,
        source=SOURCE,
        status="error" if error else "ok",
        n_records=result.stop_times,
        duration_ms=round((time.monotonic() - start) * 1000),
        error=error,
    )
    try:
        await store.record_run(run)
    except Exception:
        logger.exception("could not record the GTFS refresh")
    return error is None


def next_daily_run(now: datetime) -> datetime:
    local = now.astimezone(LISBON)
    target = local.replace(hour=DAILY_AT[0], minute=DAILY_AT[1], second=0, microsecond=0)
    if target <= local:
        target += timedelta(days=1)
    return target.astimezone(UTC)


async def schedule(job: Refresh, store: RunStore, stop: asyncio.Event) -> None:
    """Refresh at once if the last success is old, then daily; retry sooner after a failure."""
    try:
        last = await store.last_success(SOURCE)
    except Exception:
        logger.exception("could not read the last GTFS refresh")
        last = None
    now = datetime.now(UTC)
    due = now if last is None or now - last > MAX_AGE else next_daily_run(now)
    while not stop.is_set():
        with suppress(TimeoutError):
            await asyncio.wait_for(stop.wait(), max(0.0, (due - datetime.now(UTC)).total_seconds()))
        if stop.is_set():
            return
        # The wait can end a little early; do not fire twice for the same day.
        if datetime.now(UTC) < due:
            continue
        succeeded = await run_once(job, store)
        now = datetime.now(UTC)
        due = next_daily_run(now) if succeeded else now + RETRY_AFTER
