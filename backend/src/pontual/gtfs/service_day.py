"""GTFS service days: times count from "noon minus 12 h" and can go past 24:00."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

LISBON = ZoneInfo("Europe/Lisbon")


def service_day_start(day: date) -> datetime:
    """Midnight in Lisbon, except on the days the clocks change."""
    noon = datetime(day.year, day.month, day.day, 12, tzinfo=LISBON)
    return noon.astimezone(UTC) - timedelta(hours=12)


def lisbon_date(moment: datetime) -> date:
    return moment.astimezone(LISBON).date()
