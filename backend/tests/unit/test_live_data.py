"""Official arrival estimates and service alerts."""

import json
from datetime import UTC, datetime, timedelta

from helpers import FIXTURES, Record

from pontual.api import schemas
from pontual.api.arrivals import merge
from pontual.carris.models import Estimate, parse_alerts, parse_estimates

NOW = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)


def records(name: str) -> list[Record]:
    found: list[Record] = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    return found


def arrival(trip: str, minutes: int) -> schemas.Arrival:
    return schemas.Arrival(
        trip_id=trip,
        pattern_id="p",
        line_id="1",
        headsign="Centro",
        scheduled_arrival=NOW + timedelta(minutes=minutes),
    )


def test_recorded_arrivals_parse() -> None:
    estimates = parse_estimates(list(records("arrivals.json")))

    live = [e for e in estimates.values() if e.estimated is not None]
    assert live
    assert all(e.estimated is None or e.estimated.tzinfo is not None for e in live)


def test_invalid_estimate_records_are_skipped() -> None:
    assert parse_estimates([{"nothing": 1}, "text", None]) == {}


def test_recorded_alerts_parse() -> None:
    alerts = parse_alerts(list(records("alerts.json")))

    assert alerts
    first = alerts[0]
    assert first.header
    assert first.line_ids
    # Line numbers, without the operator prefix and the direction.
    assert all("[" not in line and "_" not in line for a in alerts for line in a.line_ids)


def test_alerts_are_only_active_inside_their_periods() -> None:
    start = int(NOW.timestamp())
    (alert,) = parse_alerts(
        [
            {
                "active_period": [{"start": start, "end": start + 60}],
                "header_text": {"translation": [{"language": "pt", "text": "Desvio"}]},
                "informed_entity": [{"route_id": "[X]2537_0", "stop_id": "180860"}],
            }
        ]
    )

    assert (alert.line_ids, alert.stop_ids) == (("2537",), ("180860",))
    assert alert.active(NOW)
    assert not alert.active(NOW - timedelta(seconds=1))
    assert not alert.active(NOW + timedelta(seconds=61))


def test_a_late_bus_stays_listed_after_its_scheduled_time() -> None:
    estimates = {"late": Estimate(NOW + timedelta(minutes=4), passed=False)}

    found = merge([arrival("late", -3), arrival("next", 2)], estimates, NOW, 10)

    assert [(a.trip_id, a.estimated_arrival) for a in found] == [
        ("next", None),
        ("late", NOW + timedelta(minutes=4)),
    ]


def test_buses_that_have_gone_are_left_out() -> None:
    estimates = {
        "observed": Estimate(None, passed=True),
        "early": Estimate(NOW - timedelta(minutes=5), passed=False),
    }
    scheduled = [arrival("old", -10), arrival("observed", 1), arrival("early", 3)]

    assert merge(scheduled, estimates, NOW, 10) == []


def test_an_implausible_estimate_is_ignored() -> None:
    estimates = {"t": Estimate(NOW + timedelta(hours=9), passed=False)}

    (found,) = merge([arrival("t", 5)], estimates, NOW, 10)

    assert found.estimated_arrival is None


def test_the_limit_applies_after_ordering() -> None:
    estimates = {"a": Estimate(NOW + timedelta(minutes=30), passed=False)}

    found = merge([arrival("a", 1), arrival("b", 5)], estimates, NOW, 1)

    assert [a.trip_id for a in found] == ["b"]
