"""Insights. The numbers are computed here in Python. The AI only explains them."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import date
from zoneinfo import ZoneInfo

from app.ai import prompts
from app.ai.base import AIProvider
from app.repositories.base import TaskRepository
from app.schemas import Task
from app.timeutil import local_date, today_local

MIN_TASKS_FOR_INSIGHTS = 3
INSIGHTS_MAX_TOKENS = 400


@dataclass(frozen=True)
class InsightMetrics:
    tasks_today: int
    completed_today: int
    completion_rate: float  # percent
    completions_by_hour: dict[int, int]
    peak_window: str | None


def compute_metrics(tasks_today: list[Task], today: date, tz: ZoneInfo) -> InsightMetrics:
    completed_times = [
        task.completed_at.astimezone(tz)
        for task in tasks_today
        if task.completed_at is not None and local_date(task.completed_at, tz) == today
    ]
    total = len(tasks_today)
    rate = round(100 * len(completed_times) / total, 1) if total else 0.0

    by_hour = Counter(moment.hour for moment in completed_times)
    peak = None
    if by_hour:
        # sorted() makes the earliest hour win a tie.
        hour = max(sorted(by_hour), key=lambda h: by_hour[h])
        peak = f"{hour:02d}:00-{(hour + 1) % 24:02d}:00"

    return InsightMetrics(
        tasks_today=total,
        completed_today=len(completed_times),
        completion_rate=rate,
        completions_by_hour=dict(sorted(by_hour.items())),
        peak_window=peak,
    )


def _figures_text(metrics: InsightMetrics) -> str:
    hours = ", ".join(f"{hour:02d}:00: {count}" for hour, count in metrics.completions_by_hour.items()) or "none"
    return (
        f"Tasks today: {metrics.tasks_today}\n"
        f"Completed today: {metrics.completed_today}\n"
        f"Completion rate: {metrics.completion_rate}%\n"
        f"Completions by hour: {hours}\n"
        f"Peak window: {metrics.peak_window or 'none'}"
    )


class InsightsService:
    def __init__(self, repo: TaskRepository, ai: AIProvider, tz: ZoneInfo):
        self._repo = repo
        self._ai = ai
        self._tz = tz

    async def get_insights(self) -> str:
        today = today_local(self._tz)
        tasks_today = await self._repo.list_for_date(today)
        if len(tasks_today) < MIN_TASKS_FOR_INSIGHTS:
            # Say so honestly rather than inventing patterns from too little data.
            return (
                f"Only {len(tasks_today)} task(s) today, which is not enough to spot patterns. "
                f"Add at least {MIN_TASKS_FOR_INSIGHTS} tasks and check again."
            )
        metrics = compute_metrics(tasks_today, today, self._tz)
        text = await self._ai.generate_text(
            prompts.INSIGHTS_SYSTEM, prompts.insights_user(_figures_text(metrics)), INSIGHTS_MAX_TOKENS
        )
        return text.strip()
