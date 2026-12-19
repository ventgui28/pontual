import asyncio
from collections.abc import Sequence
from datetime import datetime, timedelta

from helpers import Record, moved
from pydantic import JsonValue

from pontual.carris.client import UpstreamError
from pontual.carris.models import Vehicle
from pontual.db.repository import RunRecord
from pontual.ingestor.service import Ingestor


class Fakes:
    """In-memory API, database and Redis, each of which can be switched off."""

    def __init__(self, records: Sequence[Record], now: datetime) -> None:
        self.payload: list[JsonValue] = list(records)
        self.now = now
        self.source_down = self.store_down = self.live_down = False
        self.stored: list[list[Vehicle]] = []
        self.published: list[list[Vehicle]] = []
        self.runs: list[RunRecord] = []
        self.ingestor = Ingestor(self, self, self, now=lambda: self.now)

    async def fetch_vehicles(self) -> list[JsonValue]:
        if self.source_down:
            raise UpstreamError("HTTP 503")
        return self.payload

    async def insert_positions(self, vehicles: Sequence[Vehicle]) -> int:
        if self.store_down:
            raise ConnectionError
        self.stored.append(list(vehicles))
        return len(vehicles)

    async def record_run(self, run: RunRecord) -> None:
        if self.store_down:
            raise ConnectionError
        self.runs.append(run)

    async def update(self, vehicles: Sequence[Vehicle]) -> None:
        if self.live_down:
            raise ConnectionError
        self.published.append(list(vehicles))


async def test_only_vehicles_with_a_new_timestamp_are_written(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    first, second = vehicle_records[:2]
    fakes = Fakes([first, second], fixture_now)

    assert (await fakes.ingestor.run_once()).n_records == 2
    fakes.payload = [first, moved(second, 500)]
    assert (await fakes.ingestor.run_once()).n_records == 1

    assert [v.id for v in fakes.stored[1]] == [second["id"]]
    assert [v.id for v in fakes.published[1]] == [second["id"]]


async def test_late_data_is_stored_but_does_not_move_the_snapshot_back(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records[:1], fixture_now)
    await fakes.ingestor.run_once()

    fakes.payload = [moved(vehicle_records[0], -5000)]
    await fakes.ingestor.run_once()

    assert len(fakes.stored[1]) == 1
    assert fakes.published[1] == []


async def test_upstream_down_is_recorded_and_recovered_from(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records, fixture_now)
    fakes.source_down = True

    run = await fakes.ingestor.run_once()

    assert (run.status, run.n_records, run.error) == ("error", 0, "upstream: HTTP 503")
    assert fakes.runs == [run]
    fakes.source_down = False
    assert (await fakes.ingestor.run_once()).status == "ok"


async def test_database_down_keeps_the_live_state_and_retries_later(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records, fixture_now)
    fakes.store_down = True

    run = await fakes.ingestor.run_once()

    assert run.error == "database: ConnectionError"
    assert len(fakes.published[0]) == len(vehicle_records)
    fakes.store_down = False
    assert (await fakes.ingestor.run_once()).n_records == len(vehicle_records)


async def test_redis_down_is_retried_later(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records, fixture_now)
    fakes.live_down = True

    assert (await fakes.ingestor.run_once()).error == "redis: ConnectionError"
    fakes.live_down = False
    await fakes.ingestor.run_once()

    assert len(fakes.published[0]) == len(vehicle_records)


async def test_forgets_vehicles_that_disappeared(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records[:1], fixture_now)
    await fakes.ingestor.run_once()

    fakes.now = fixture_now + timedelta(hours=2)
    fakes.payload = [moved(vehicle_records[1], 2 * 3600 * 1000)]
    await fakes.ingestor.run_once()

    assert vehicle_records[0]["id"] not in fakes.ingestor.dedupe


async def test_loop_stops_after_the_duration(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    fakes = Fakes(vehicle_records, fixture_now)

    await fakes.ingestor.run(0.01, asyncio.Event(), duration_s=0.05)

    assert len(fakes.runs) >= 2
