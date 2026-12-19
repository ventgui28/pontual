import zipfile
from pathlib import Path

import pytest
from record_fixtures import (
    MAX_VEHICLES,
    Row,
    Vehicle,
    pick_lines,
    read_rows,
    reduce_feed,
    reduce_vehicles,
    write_rows,
)


def make_feed(path: Path) -> None:
    """Synthetic feed: line 100 has a late trip, line 200 is extra, line 900 is never picked."""
    lines = ["100", "200", "300", "900"]
    trips: list[Row] = [
        {
            "trip_id": f"t{line}-{n}",
            "route_id": f"r{line}",
            "shape_id": f"s{line}",
            "service_id": f"c{line}",
        }
        for line in lines
        for n in range(5)
    ]
    stop_times: list[Row] = [
        {
            "trip_id": t["trip_id"],
            "stop_id": f"p{t['route_id']}",
            "arrival_time": "25:10:00" if t["trip_id"] == "t100-4" else "08:00:00",
        }
        for t in trips
    ]
    tables: dict[str, list[Row]] = {
        "agency.txt": [{"agency_id": "a"}],
        "feed_info.txt": [{"feed_version": "1"}],
        "plans.txt": [{"agency_id": "a"}],
        "routes.txt": [
            {"route_id": f"r{line}", "route_short_name": line, "agency_id": "a"} for line in lines
        ],
        "trips.txt": trips,
        "stop_times.txt": stop_times,
        "stops.txt": [{"stop_id": f"pr{line}"} for line in lines],
        "shapes.txt": [{"shape_id": f"s{line}"} for line in lines],
        "calendar_dates.txt": [{"service_id": f"c{line}"} for line in lines],
    }
    with zipfile.ZipFile(path, "w") as feed:
        for name, rows in tables.items():
            write_rows(feed, name, rows)


def vehicle(number: int, trip_id: str) -> Vehicle:
    return {"id": f"v{number:03}", "trip_id": trip_id, "license_plate": "AA-00-AA"}


VEHICLES = [
    vehicle(1, "t200-3"),
    vehicle(2, "t200-4"),
    vehicle(3, "t300-0"),
    vehicle(4, "t300-1"),
    vehicle(5, "t100-0"),
]


def test_reduced_feed_is_consistent_and_keeps_late_trip(tmp_path: Path) -> None:
    source, target = tmp_path / "full.zip", tmp_path / "small.zip"
    make_feed(source)

    trip_ids = reduce_feed(source, target, VEHICLES)

    with zipfile.ZipFile(target) as feed:
        trips = list(read_rows(feed, "trips.txt"))
        stop_times = list(read_rows(feed, "stop_times.txt"))
        for table, key, referenced in [
            ("routes.txt", "route_id", {t["route_id"] for t in trips}),
            ("shapes.txt", "shape_id", {t["shape_id"] for t in trips}),
            ("calendar_dates.txt", "service_id", {t["service_id"] for t in trips}),
            ("stops.txt", "stop_id", {s["stop_id"] for s in stop_times}),
        ]:
            assert {row[key] for row in read_rows(feed, table)} == referenced, table

    assert {s["trip_id"] for s in stop_times} == trip_ids
    assert {"t100-4", "t200-3", "t200-4", "t300-0", "t300-1", "t100-0"} <= trip_ids
    assert not any(trip.startswith("t900") for trip in trip_ids)


def test_pick_lines_requires_a_trip_past_midnight() -> None:
    with pytest.raises(ValueError, match="past midnight"):
        pick_lines(VEHICLES, {"t100-0": "100"}, set())


def test_reduce_vehicles_limits_orders_and_strips_plates() -> None:
    vehicles = [vehicle(n, "other") for n in range(MAX_VEHICLES)] + [vehicle(999, "kept")]

    reduced = reduce_vehicles(vehicles, {"kept"})

    assert len(reduced) == MAX_VEHICLES
    assert reduced[0]["id"] == "v999"
    assert all(v["license_plate"] is None for v in reduced)
