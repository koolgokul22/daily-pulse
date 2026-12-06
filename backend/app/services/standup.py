from __future__ import annotations

from datetime import date
from zoneinfo import ZoneInfo

from app.ai import prompts
from app.ai.base import AIProvider
from app.repositories.base import TaskRepository
from app.schemas import Task
from app.timeutil import local_date, today_local

NOTHING_DONE_MESSAGE = (
    "No tasks were completed today, so there is nothing to report yet."
)
STANDUP_MAX_TOKENS = 400


class StandupService:
    def __init__(self, repo: TaskRepository, ai: AIProvider, tz: ZoneInfo):
        self._repo = repo
        self._ai = ai
        self._tz = tz

    async def get_standup(self) -> str:
        today = today_local(self._tz)
        touched_today = await self._repo.list_for_date(today)
        done = [
            task.title
            for task in touched_today
            if task.completed_at is not None
            and local_date(task.completed_at, self._tz) == today
        ]
        if not done:
            # Skip the AI call entirely when there is nothing to report.
            return NOTHING_DONE_MESSAGE
        in_progress: list[tuple[str, list[str]]] = []
        pending: list[str] = []
        # All open tasks, not just today's: a step finished today can belong to an older task.
        for task in await self._repo.list():
            if task.completed:
                continue
            steps = self._steps_finished_on(task, today)
            if steps:
                in_progress.append((task.title, steps))
            else:
                pending.append(task.title)
        text = await self._ai.generate_text(
            prompts.STANDUP_SYSTEM,
            prompts.standup_user(done, in_progress, pending),
            STANDUP_MAX_TOKENS,
        )
        return text.strip()

    def _steps_finished_on(self, task: Task, day: date) -> list[str]:
        return [
            subtask.title
            for subtask in task.subtasks
            if subtask.completed_at is not None
            and local_date(subtask.completed_at, self._tz) == day
        ]
