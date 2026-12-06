"""The one place that defines time: UTC for storage, the app timezone for 'today'."""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo


def now_utc() -> datetime:
    return datetime.now(UTC)


def local_date(moment: datetime, tz: ZoneInfo) -> date:
    """The calendar date a stored UTC timestamp falls on in the app timezone."""
    return moment.astimezone(tz).date()


def today_local(tz: ZoneInfo) -> date:
    """'Today' for the whole app."""
    return datetime.now(tz).date()
