"""Record small, self-consistent test fixtures from the live Carris Metropolitana API.

Usage (from backend/): uv run python scripts/record_fixtures.py [--gtfs-zip PATH]
"""

import argparse
import csv
import io
import json
import tempfile
import zipfile
from collections import Counter
from collections.abc import Iterator, Mapping, Sequence
from pathlib import Path

import httpx
from pydantic import JsonValue

from pontual.config import Settings

Row = dict[str, str]
Vehicle = dict[str, JsonValue]

FIXTURES_DIR = Path(__file__).resolve().parent.parent / "tests" / "fixtures"
MAX_LINES = 3
MAX_VEHICLES = 50
TRIPS_PER_SHAPE = 2
AFTER_MIDNIGHT = "24:00:00"
# Fixed timestamp so that re-recording identical data yields an identical zip.
ZIP_DATE = (2026, 1, 1, 0, 0, 0)


def read_rows(feed: zipfile.ZipFile, name: str) -> Iterator[Row]:
    with feed.open(name) as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def write_rows(target: zipfile.ZipFile, name: str, rows: Sequence[Row]) -> None:
    if not rows:
        raise ValueError(f"No rows left for {name}")
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    info = zipfile.ZipInfo(name, date_time=ZIP_DATE)
    info.compress_type = zipfile.ZIP_DEFLATED
    target.writestr(info, buffer.getvalue())


def pick_lines(
    vehicles: Sequence[Vehicle], line_of_trip: Mapping[str, str], late_trips: set[str]
) -> list[str]:
    """Busiest lines, making sure the first one has a trip that runs past midnight."""
    counts = Counter(
        line_of_trip[trip] for v in vehicles if (trip := str(v["trip_id"])) in line_of_trip
    )
    ranked = sorted(counts, key=lambda line: (-counts[line], line))
    late_lines = {line_of_trip[trip] for trip in late_trips if trip in line_of_trip}
    first = next((line for line in ranked if line in late_lines), None)
    if first is None:
        first = min(late_lines, default=None)
    if first is None:
        raise ValueError("The feed has no trip running past midnight")
    return [first, *[line for line in ranked if line != first]][:MAX_LINES]


def pick_trips(trips: Sequence[Row], vehicle_trips: set[str], late_trips: set[str]) -> list[Row]:
    """Trips with a live vehicle, a few per shape, and one past midnight."""
    per_shape: Counter[str] = Counter()
    picked: dict[str, Row] = {}
    for trip in sorted(trips, key=lambda t: t["trip_id"]):
        if trip["trip_id"] in vehicle_trips:
            picked[trip["trip_id"]] = trip
        elif per_shape[trip["shape_id"]] < TRIPS_PER_SHAPE:
            per_shape[trip["shape_id"]] += 1
            picked[trip["trip_id"]] = trip
    late = sorted((t for t in trips if t["trip_id"] in late_trips), key=lambda t: t["trip_id"])
    if late:
        picked[late[0]["trip_id"]] = late[0]
    return list(picked.values())


def reduce_vehicles(vehicles: Sequence[Vehicle], trip_ids: set[str]) -> list[Vehicle]:
    """Vehicles matching the reduced feed first, padded with others for parsing variety."""
    ordered = sorted(vehicles, key=lambda v: (str(v["trip_id"]) not in trip_ids, str(v["id"])))
    return [{**v, "license_plate": None} for v in ordered[:MAX_VEHICLES]]


def reduce_feed(source: Path, target: Path, vehicles: Sequence[Vehicle]) -> set[str]:
    """Write a referentially consistent subset of a GTFS zip and return its trip IDs."""
    with zipfile.ZipFile(source) as feed:
        routes = list(read_rows(feed, "routes.txt"))
        line_of_route = {r["route_id"]: r["route_short_name"] for r in routes}
        all_trips = list(read_rows(feed, "trips.txt"))
        line_of_trip = {t["trip_id"]: line_of_route[t["route_id"]] for t in all_trips}
        late_trips = {
            st["trip_id"]
            for st in read_rows(feed, "stop_times.txt")
            if st["arrival_time"] >= AFTER_MIDNIGHT
        }

        lines = set(pick_lines(vehicles, line_of_trip, late_trips))
        vehicle_trips = {str(v["trip_id"]) for v in vehicles}
        trips = pick_trips(
            [t for t in all_trips if line_of_trip[t["trip_id"]] in lines],
            vehicle_trips,
            late_trips,
        )
        trip_ids = {t["trip_id"] for t in trips}
        stop_times = [s for s in read_rows(feed, "stop_times.txt") if s["trip_id"] in trip_ids]

        stop_ids = {s["stop_id"] for s in stop_times}
        shape_ids = {t["shape_id"] for t in trips}
        service_ids = {t["service_id"] for t in trips}
        route_ids = {t["route_id"] for t in trips}
        kept_routes = [r for r in routes if r["route_id"] in route_ids]
        agency_ids = {r["agency_id"] for r in kept_routes}

        tables: dict[str, list[Row]] = {
            "agency.txt": [
                a for a in read_rows(feed, "agency.txt") if a["agency_id"] in agency_ids
            ],
            "feed_info.txt": list(read_rows(feed, "feed_info.txt")),
            "plans.txt": [p for p in read_rows(feed, "plans.txt") if p["agency_id"] in agency_ids],
            "routes.txt": kept_routes,
            "trips.txt": trips,
            "stop_times.txt": stop_times,
            "stops.txt": [s for s in read_rows(feed, "stops.txt") if s["stop_id"] in stop_ids],
            "shapes.txt": [s for s in read_rows(feed, "shapes.txt") if s["shape_id"] in shape_ids],
            "calendar_dates.txt": [
                c for c in read_rows(feed, "calendar_dates.txt") if c["service_id"] in service_ids
            ],
        }

    with zipfile.ZipFile(target, "w") as reduced:
        for name, rows in tables.items():
            write_rows(reduced, name, rows)
    return trip_ids


def reduce_arrivals(arrivals: Sequence[Vehicle], keep: int = 10) -> list[Vehicle]:
    """A few arrivals, those with an official estimate first."""
    live = [a for a in arrivals if a.get("estimated_arrival_unix")]
    other = [a for a in arrivals if not a.get("estimated_arrival_unix")]
    return [*live[:3], *other][:keep]


def reduce_alerts(alerts: Sequence[Vehicle], keep: int = 6) -> list[Vehicle]:
    """The smallest alerts, which keeps the fixture readable."""
    return sorted(alerts, key=lambda a: len(json.dumps(a)))[:keep]


def download(client: httpx.Client, path: str, target: Path) -> None:
    with client.stream("GET", path) as response:
        response.raise_for_status()
        with target.open("wb") as out:
            for chunk in response.iter_bytes():
                out.write(chunk)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gtfs-zip", type=Path, help="use an already downloaded GTFS zip")
    args = parser.parse_args()
    settings = Settings()

    with (
        httpx.Client(
            base_url=settings.carris_base_url,
            headers={"User-Agent": settings.carris_user_agent},
            timeout=300,
        ) as client,
        tempfile.TemporaryDirectory() as tmp,
    ):
        source: Path | None = args.gtfs_zip
        if source is None:
            source = Path(tmp) / "gtfs.zip"
            download(client, "/gtfs", source)
        response = client.get("/vehicles")
        response.raise_for_status()
        vehicles: list[Vehicle] = response.json()

        FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
        stop = next(s for v in vehicles if (s := str(v.get("stop_id", ""))).isdigit())
        for name, path, reduce in (
            ("arrivals.json", f"/arrivals/by_stop/{stop}", reduce_arrivals),
            ("alerts.json", "/alerts", reduce_alerts),
        ):
            live = client.get(path)
            live.raise_for_status()
            (FIXTURES_DIR / name).write_text(
                json.dumps(reduce(live.json()), ensure_ascii=False, indent=1) + "\n",
                encoding="utf-8",
                newline="\n",
            )
        trip_ids = reduce_feed(source, FIXTURES_DIR / "gtfs.zip", vehicles)
        reduced = reduce_vehicles(vehicles, trip_ids)
        (FIXTURES_DIR / "vehicles.json").write_text(
            json.dumps(reduced, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
            newline="\n",
        )
    print(f"Recorded {len(reduced)} vehicles and {len(trip_ids)} trips in {FIXTURES_DIR}")


if __name__ == "__main__":
    main()
