"""Turning positions along a pattern into stop passages."""

from datetime import UTC, date, datetime, timedelta

from hypothesis import given
from hypothesis import strategies as st

from pontual.delays.passages import Call, Fix, passages, pick_service_day

START = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)


def at(seconds: float) -> datetime:
    return START + timedelta(seconds=seconds)


def fixes(*points: tuple[float, float]) -> list[Fix]:
    return [Fix(at(seconds), metres) for seconds, metres in points]


CALLS = [Call(1, "a", 0.0), Call(2, "b", 500.0), Call(3, "c", 1000.0)]


def times(found: list[tuple[Call, datetime, str]]) -> dict[str, float]:
    return {call.stop_id: (when - START).total_seconds() for call, when, _ in found}


def test_the_time_at_a_stop_is_interpolated_between_the_two_positions() -> None:
    found = passages(fixes((0, 300), (40, 700)), CALLS)

    assert times(found) == {"b": 20}
    assert found[0][2] == "interpolated"


def test_a_position_next_to_the_stop_counts_as_proximity() -> None:
    (found,) = passages(fixes((0, 300), (20, 495), (40, 700)), CALLS)

    assert found[2] == "gps_proximity"


def test_the_first_stop_is_left_when_the_bus_moves_off_not_while_it_waits() -> None:
    found = passages(fixes((0, 0), (300, 0), (600, 5), (620, 105)), CALLS)

    assert 600 < times(found)["a"] < 610


def test_positions_out_of_order_give_the_same_result() -> None:
    ordered = fixes((0, 300), (20, 450), (40, 700))

    assert passages(ordered[::-1], CALLS) == passages(ordered, CALLS)


def test_a_gps_jump_is_discarded() -> None:
    # 650 m in one second is not a bus.
    found = passages(fixes((0, 300), (1, 950), (40, 600)), CALLS)

    assert times(found).keys() == {"b"}
    assert times(found)["b"] > 20


def test_small_backward_noise_does_not_create_a_second_passage() -> None:
    found = passages(fixes((0, 450), (20, 520), (40, 490), (60, 560)), CALLS)

    assert [call.stop_id for call, _, _ in found] == ["b"]


def test_nothing_is_guessed_across_a_long_silence() -> None:
    assert passages(fixes((0, 300), (600, 700)), CALLS) == []


def test_stops_very_close_together_are_both_passed() -> None:
    close = [Call(1, "a", 400.0), Call(2, "b", 410.0)]

    found = passages(fixes((0, 300), (30, 600)), close)

    assert times(found)["a"] < times(found)["b"]


def test_one_position_or_no_stops_give_nothing() -> None:
    assert passages(fixes((0, 300)), CALLS) == []
    assert passages(fixes((0, 300), (20, 700)), []) == []


@given(
    start=st.floats(0, 900),
    step=st.floats(1, 500),
    seconds=st.integers(30, 300),
)
def test_an_interpolated_time_is_never_outside_the_two_positions(
    start: float, step: float, seconds: int
) -> None:
    found = passages(fixes((0, start), (seconds, start + step)), CALLS)

    assert all(at(0) <= when <= at(seconds) for _, when, _ in found)


def test_after_midnight_the_service_day_is_the_previous_one() -> None:
    # 25:10 of the 18th is 01:10 of the 19th, Lisbon time (UTC in winter).
    seen = datetime(2026, 12, 19, 1, 14, tzinfo=UTC)
    days = [date(2026, 12, 18), date(2026, 12, 19)]

    found = pick_service_day(seen, 25 * 3600 + 600, days)

    assert found == (date(2026, 12, 18), datetime(2026, 12, 19, 1, 10, tzinfo=UTC))


def test_a_time_far_from_every_service_day_is_not_matched() -> None:
    seen = datetime(2026, 12, 19, 18, 0, tzinfo=UTC)

    assert pick_service_day(seen, 8 * 3600, [date(2026, 12, 19)]) is None
    assert pick_service_day(seen, 18 * 3600, []) is None
