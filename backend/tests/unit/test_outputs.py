import json
import logging
import sys
from datetime import datetime

from helpers import Record

from pontual.carris.models import Vehicle
from pontual.ingestor.snapshot import vehicle_state
from pontual.observability.logs import JsonFormatter


def test_snapshot_state_follows_the_api_shape(
    vehicle_records: list[Record], fixture_now: datetime
) -> None:
    record = vehicle_records[0] | {"trip_id": None, "timestamp": 1_797_706_954_000}

    state = vehicle_state(Vehicle.model_validate(record))

    assert state["speed_kmh"] == record["speed"]
    assert state["observed_at"] == "2026-12-19T19:02:34Z"
    assert "trip_id" not in state
    assert "occupancy" not in state


def test_log_lines_are_json() -> None:
    try:
        raise ValueError("boom")
    except ValueError:
        record = logging.LogRecord(
            "pontual", logging.ERROR, __file__, 1, "falha %d", (7,), sys.exc_info()
        )

    entry = json.loads(JsonFormatter().format(record))

    assert (entry["level"], entry["message"]) == ("ERROR", "falha 7")
    assert "boom" in entry["exception"]
