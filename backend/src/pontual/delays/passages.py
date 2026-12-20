"""From the positions of one bus along its pattern to the moment it passed each stop.

Pure functions; see docs/adr/0005-passage-detection.md for the method and its limits.
"""

import itertools
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from pontual.gtfs.service_day import service_day_start

# 120 km/h: anything faster is a GPS jump.
MAX_SPEED_M_S = 120 / 3.6
# Further back than this is not noise.
BACKWARD_TOLERANCE_M = 50.0
# Nothing is interpolated across a longer silence.
MAX_GAP = timedelta(minutes=5)
# At the first stop, the bus passes when it has moved this far: waiting there is not passing.
DEPARTED_M = 30.0
NEAR_M = 20.0
# A passage further than this from the timetable belongs to something else.
MAX_DELAY = timedelta(hours=1)


@dataclass(frozen=True)
class Fix:
    at: datetime
    # Distance from the start of the pattern.
    metres: float


@dataclass(frozen=True)
class Call:
    """A stop of a trip."""

    sequence: int
    stop_id: str
    metres: float


def _clean(fixes: Sequence[Fix]) -> list[Fix]:
    """In time order, without jumps, never going backwards."""
    kept: list[Fix] = []
    for fix in sorted(fixes, key=lambda f: (f.at, f.metres)):
        if not kept:
            kept.append(fix)
            continue
        last = kept[-1]
        elapsed = (fix.at - last.at).total_seconds()
        moved = fix.metres - last.metres
        if elapsed <= 0 or moved < -BACKWARD_TOLERANCE_M or moved > MAX_SPEED_M_S * elapsed:
            continue
        kept.append(Fix(fix.at, max(fix.metres, last.metres)))
    return kept


def passages(fixes: Sequence[Fix], calls: Sequence[Call]) -> list[tuple[Call, datetime, str]]:
    """The stops passed, when, and how the time was obtained."""
    clean = _clean(fixes)
    found: list[tuple[Call, datetime, str]] = []
    for before, after in itertools.pairwise(clean):
        if after.at - before.at > MAX_GAP:
            continue
        for call in calls:
            target = max(call.metres, DEPARTED_M)
            if not before.metres < target <= after.metres:
                continue
            part = (target - before.metres) / (after.metres - before.metres)
            near = min(target - before.metres, after.metres - target) <= NEAR_M
            found.append(
                (
                    call,
                    before.at + (after.at - before.at) * part,
                    "gps_proximity" if near else "interpolated",
                )
            )
    return found


def pick_service_day(
    passed_at: datetime, scheduled_s: int, days: Sequence[date]
) -> tuple[date, datetime] | None:
    """The service day, among those the trip runs, whose timetable is closest to what was seen."""
    options = [(day, service_day_start(day) + timedelta(seconds=scheduled_s)) for day in days]
    if not options:
        return None
    best = min(options, key=lambda option: abs(passed_at - option[1]))
    return best if abs(passed_at - best[1]) <= MAX_DELAY else None
