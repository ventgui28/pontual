"""Integrity checks for the recorded fixtures that later phases build on."""

import json
import zipfile
from pathlib import Path

from record_fixtures import AFTER_MIDNIGHT, read_rows

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


def test_recorded_fixtures_are_consistent() -> None:
    vehicles = json.loads((FIXTURES / "vehicles.json").read_text(encoding="utf-8"))
    with zipfile.ZipFile(FIXTURES / "gtfs.zip") as feed:
        trip_ids = {row["trip_id"] for row in read_rows(feed, "trips.txt")}
        stop_ids = {row["stop_id"] for row in read_rows(feed, "stops.txt")}
        stop_times = list(read_rows(feed, "stop_times.txt"))

    assert {row["trip_id"] for row in stop_times} == trip_ids
    assert {row["stop_id"] for row in stop_times} <= stop_ids
    assert any(row["arrival_time"] >= AFTER_MIDNIGHT for row in stop_times)
    assert any(vehicle["trip_id"] in trip_ids for vehicle in vehicles)
    assert all(vehicle["license_plate"] is None for vehicle in vehicles)
