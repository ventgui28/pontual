import json
from datetime import UTC, datetime, timedelta

import pytest
from helpers import FIXTURES, Record


@pytest.fixture
def vehicle_records() -> list[Record]:
    records: list[Record] = json.loads((FIXTURES / "vehicles.json").read_text(encoding="utf-8"))
    return records


@pytest.fixture
def fixture_now(vehicle_records: list[Record]) -> datetime:
    """A "current time" just after the newest record of the fixture."""
    newest = max(int(str(r["timestamp"])) for r in vehicle_records)
    return datetime.fromtimestamp(newest / 1000, tz=UTC) + timedelta(seconds=1)
