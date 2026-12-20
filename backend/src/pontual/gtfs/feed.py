"""Reading the GTFS zip published by Carris Metropolitana (see docs/carris-api.md).

Files are streamed row by row: stop_times.txt alone is over 500 MB uncompressed.
"""

import csv
import io
import re
import zipfile
from collections.abc import Iterator, Mapping
from datetime import date, datetime

Row = Mapping[str, str]

REQUIRED_COLUMNS: dict[str, frozenset[str]] = {
    "routes.txt": frozenset({"route_id", "route_short_name", "route_long_name"}),
    "trips.txt": frozenset({"trip_id", "route_id", "service_id", "shape_id"}),
    "stops.txt": frozenset({"stop_id", "stop_name", "stop_lat", "stop_lon"}),
    "stop_times.txt": frozenset({"trip_id", "stop_id", "stop_sequence", "arrival_time"}),
    "shapes.txt": frozenset({"shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence"}),
    "calendar_dates.txt": frozenset({"service_id", "date", "exception_type"}),
}

_TIME = re.compile(r"(\d{1,2}):([0-5]\d):([0-5]\d)")


class FeedError(Exception):
    """The zip is not a feed we can load."""


def check(feed: zipfile.ZipFile) -> None:
    """Fail early if a required file or column is missing, or a required file is empty."""
    names = set(feed.namelist())
    for name, columns in REQUIRED_COLUMNS.items():
        if name not in names:
            raise FeedError(f"{name} is missing")
        first = next(read_rows(feed, name), None)
        if first is None:
            raise FeedError(f"{name} is empty")
        if missing := columns - first.keys():
            raise FeedError(f"{name} lacks the columns {', '.join(sorted(missing))}")


def read_rows(feed: zipfile.ZipFile, name: str) -> Iterator[Row]:
    with feed.open(name) as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def seconds(value: str) -> int | None:
    """GTFS time as seconds since the start of the service day; may exceed 24 hours."""
    if not value:
        return None
    match = _TIME.fullmatch(value.strip())
    if match is None:
        raise FeedError(f"invalid time: {value!r}")
    hours, minutes, secs = (int(part) for part in match.groups())
    return hours * 3600 + minutes * 60 + secs


def distance(value: str) -> float | None:
    """shape_dist_traveled as published: in kilometres or in metres, depending on the agency."""
    return float(value) if value else None


def gtfs_date(value: str) -> date:
    return datetime.strptime(value, "%Y%m%d").date()  # noqa: DTZ007 - a calendar date


def optional_date(value: str | None) -> date | None:
    return gtfs_date(value) if value else None


def legacy_ids(value: str) -> list[str]:
    """Old identifiers of a stop; one or several in the same field."""
    return [part for part in re.split(r"[|,;\s]+", value) if part]
