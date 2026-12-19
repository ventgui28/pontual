from datetime import UTC, datetime, timedelta

import pytest
from helpers import Record
from pydantic import JsonValue

from pontual.carris.models import Vehicle, parse_vehicles


def test_every_fixture_record_is_valid(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    vehicles, invalid = parse_vehicles(list(vehicle_records), fixture_now)

    assert invalid == 0
    assert len(vehicles) == len(vehicle_records)
    assert all(v.occupancy is None for v in vehicles)


def test_timestamp_is_read_as_milliseconds_in_utc(vehicle_records: list[Record]) -> None:
    vehicle = Vehicle.model_validate(vehicle_records[0] | {"timestamp": 1_797_706_954_500})

    assert vehicle.observed_at == datetime(2026, 12, 19, 19, 2, 34, 500_000, tzinfo=UTC)


@pytest.mark.parametrize(
    "change",
    [
        {"id": ""},
        {"id": None},
        {"lat": 91},
        {"lon": "west"},
        {"timestamp": None},
        {"timestamp": 1_797_706_954},  # seconds instead of milliseconds
        {"timestamp": 10**20},
        {"speed": -1},
    ],
)
def test_invalid_records_are_counted_and_discarded(
    change: Record, vehicle_records: list[Record], fixture_now: datetime
) -> None:
    payload: list[JsonValue] = [vehicle_records[0], vehicle_records[1] | change, "garbage"]

    vehicles, invalid = parse_vehicles(payload, fixture_now)

    assert [v.id for v in vehicles] == [vehicle_records[0]["id"]]
    assert invalid == 2


@pytest.mark.parametrize("offset", [timedelta(hours=-2), timedelta(minutes=10)])
def test_implausible_observation_times_are_discarded(
    offset: timedelta, vehicle_records: list[Record], fixture_now: datetime
) -> None:
    timestamp = int((fixture_now + offset).timestamp() * 1000)

    assert parse_vehicles([vehicle_records[0] | {"timestamp": timestamp}], fixture_now) == ([], 1)


def test_known_occupancy_is_kept(vehicle_records: list[Record]) -> None:
    record = vehicle_records[0] | {"occupancy_status": "FULL"}

    assert Vehicle.model_validate(record).occupancy == "FULL"
