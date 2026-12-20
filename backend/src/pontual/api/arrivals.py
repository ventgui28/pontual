"""Puts the official estimates next to the timetable."""

from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta

from pontual.api import schemas
from pontual.carris.models import Estimate

# How far back the timetable is read, so that late buses are not lost.
LOOKBACK = timedelta(minutes=45)
# An estimate further than this from the timetable is taken to be a mistake.
MAX_DEVIATION = timedelta(hours=2)
# A bus due within the last minute may still be at the stop.
GRACE = timedelta(minutes=1)


def merge(
    scheduled: Sequence[schemas.Arrival],
    estimates: Mapping[str, Estimate],
    now: datetime,
    limit: int,
) -> list[schemas.Arrival]:
    """The buses still to come, ordered by when they are expected."""
    coming: list[tuple[datetime, schemas.Arrival]] = []
    for arrival in scheduled:
        estimate = estimates.get(arrival.trip_id)
        if estimate is not None and estimate.passed:
            continue
        expected = None if estimate is None else estimate.estimated
        if expected is not None and abs(expected - arrival.scheduled_arrival) > MAX_DEVIATION:
            expected = None
        when = expected or arrival.scheduled_arrival
        # Without an estimate, a scheduled time in the past is all there is to go by.
        if when < (now - GRACE if expected else now):
            continue
        coming.append((when, arrival.model_copy(update={"estimated_arrival": expected})))
    coming.sort(key=lambda item: (item[0], item[1].trip_id))
    return [arrival for _, arrival in coming[:limit]]
