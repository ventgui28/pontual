import asyncio
import hashlib
import io
import zipfile
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from helpers import FIXTURES

from pontual.db.repository import RunRecord
from pontual.gtfs import feed, refresh
from pontual.gtfs.load import LoadResult, dsn


def zip_of(files: dict[str, str]) -> zipfile.ZipFile:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return zipfile.ZipFile(buffer)


def minimal_files() -> dict[str, str]:
    return {
        name: ",".join(sorted(columns)) + "\n" + ",".join("1" for _ in columns) + "\n"
        for name, columns in feed.REQUIRED_COLUMNS.items()
    }


def test_the_fixture_feed_is_accepted() -> None:
    with zipfile.ZipFile(FIXTURES / "gtfs.zip") as archive:
        feed.check(archive)


@pytest.mark.parametrize(
    ("content", "message"),
    [(None, "missing"), ("trip_id\n", "empty"), ("trip_id\n1\n", "lacks the columns")],
)
def test_incomplete_feeds_are_refused(content: str | None, message: str) -> None:
    files = minimal_files()
    if content is None:
        del files["trips.txt"]
    else:
        files["trips.txt"] = content

    with pytest.raises(feed.FeedError, match=message):
        feed.check(zip_of(files))


@pytest.mark.parametrize(
    ("value", "expected"),
    [("00:00:00", 0), ("6:05:09", 21909), ("30:45:00", 110700), ("", None)],
)
def test_times_past_midnight_become_seconds(value: str, expected: int | None) -> None:
    assert feed.seconds(value) == expected


def test_invalid_time() -> None:
    with pytest.raises(feed.FeedError):
        feed.seconds("noon")


def test_distances_are_converted_from_kilometres() -> None:
    assert feed.metres("1.25") == 1250
    assert feed.metres("") is None


def test_dates_and_legacy_ids() -> None:
    assert feed.gtfs_date("20261219") == date(2026, 12, 19)
    assert feed.optional_date("") is None
    assert feed.legacy_ids("010009") == ["010009"]
    assert feed.legacy_ids("010009|010010, 010011") == ["010009", "010010", "010011"]
    assert feed.legacy_ids("") == []


def test_dsn_drops_the_sqlalchemy_driver() -> None:
    assert dsn("postgresql+asyncpg://u:p@h/db") == "postgresql://u:p@h/db"


async def test_download_returns_the_sha256(tmp_path: Path) -> None:
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=b"zip bytes"))
    target = tmp_path / "gtfs.zip"

    async with httpx.AsyncClient(base_url="https://carris.test/v2", transport=transport) as http:
        sha256 = await refresh.download(http, target)

    assert sha256 == hashlib.sha256(b"zip bytes").hexdigest()
    assert target.read_bytes() == b"zip bytes"


async def test_download_fails_on_http_errors(tmp_path: Path) -> None:
    transport = httpx.MockTransport(lambda request: httpx.Response(503))

    async with httpx.AsyncClient(base_url="https://carris.test/v2", transport=transport) as http:
        with pytest.raises(httpx.HTTPStatusError):
            await refresh.download(http, tmp_path / "gtfs.zip")


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        # Winter: Lisbon is UTC.
        (datetime(2026, 12, 19, 1, 0, tzinfo=UTC), datetime(2026, 12, 19, 3, 30, tzinfo=UTC)),
        (datetime(2026, 12, 19, 3, 30, tzinfo=UTC), datetime(2026, 12, 20, 3, 30, tzinfo=UTC)),
        # Summer: Lisbon is UTC+1.
        (datetime(2026, 7, 1, 12, 0, tzinfo=UTC), datetime(2026, 7, 2, 2, 30, tzinfo=UTC)),
    ],
)
def test_next_daily_run_is_at_half_past_three_in_lisbon(now: datetime, expected: datetime) -> None:
    assert refresh.next_daily_run(now) == expected


class FakeStore:
    def __init__(self, last: datetime | None = None, *, broken: bool = False) -> None:
        self.runs: list[RunRecord] = []
        self.last = last
        self.broken = broken

    async def record_run(self, run: RunRecord) -> None:
        if self.broken:
            raise OSError("database down")
        self.runs.append(run)

    async def last_success(self, source: str) -> datetime | None:
        if self.broken:
            raise OSError("database down")
        return self.last


async def test_runs_are_recorded_and_failures_do_not_raise() -> None:
    store = FakeStore()

    async def loads() -> LoadResult:
        return LoadResult(changed=True, stop_times=12)

    async def fails() -> LoadResult:
        raise OSError("no network")

    assert await refresh.run_once(loads, store)
    assert not await refresh.run_once(fails, store)
    assert [(r.source, r.status, r.n_records) for r in store.runs] == [
        ("gtfs", "ok", 12),
        ("gtfs", "error", 0),
    ]
    assert store.runs[1].error == "OSError: no network"
    assert await refresh.run_once(loads, FakeStore(broken=True))


@pytest.mark.parametrize("broken", [False, True])
async def test_schedule_refreshes_at_once_when_there_is_no_recent_feed(broken: bool) -> None:
    stop = asyncio.Event()
    calls = 0

    async def job() -> LoadResult:
        nonlocal calls
        calls += 1
        stop.set()
        return LoadResult(changed=False)

    await asyncio.wait_for(refresh.schedule(job, FakeStore(broken=broken), stop), 5)

    assert calls == 1


async def test_schedule_waits_when_the_feed_is_recent() -> None:
    stop = asyncio.Event()

    async def job() -> LoadResult:
        raise AssertionError("must not run")

    store = FakeStore(last=datetime.now(UTC) - timedelta(minutes=1))
    task = asyncio.create_task(refresh.schedule(job, store, stop))
    await asyncio.sleep(0.05)
    stop.set()
    await asyncio.wait_for(task, 5)

    assert store.runs == []
