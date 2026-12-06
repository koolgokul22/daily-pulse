from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime

from app.ai import prompts
from app.ai.base import AIError, AIProvider
from app.repositories.base import TaskRepository
from app.schemas import Subtask, SubtaskDraft, Task, TaskCreate
from app.timeutil import now_utc

logger = logging.getLogger(__name__)

MIN_SUBTASKS = 3
MAX_SUBTASKS = 5
SUBTASK_MAX_TOKENS = 300


class SubtaskNotFoundError(Exception):
    pass


class TaskConflictError(Exception):
    """The change is not allowed in the task's current state."""


class TaskService:
    def __init__(self, repo: TaskRepository, ai: AIProvider):
        self._repo = repo
        self._ai = ai
        # Held from read to write, so two quick changes to one task cannot overwrite each other.
        self._lock = asyncio.Lock()

    async def list_tasks(self) -> list[Task]:
        return await self._repo.list()

    async def create_task(self, payload: TaskCreate) -> Task:
        titles = await self._subtask_titles_for(payload.title)
        now = now_utc()
        task = Task(
            id=str(uuid.uuid4()),
            title=payload.title,
            subtasks=[_new_subtask(title, now) for title in titles],
            created_at=now,
            updated_at=now,
        )
        await self._repo.add(task)
        return task

    async def complete_task(self, task_id: str) -> Task | None:
        """Complete a task directly. Only possible when no subtask is still open."""
        async with self._lock:
            task = await self._repo.get(task_id)
            if task is None:
                return None
            if task.completed:
                # Idempotent: keep the original completed_at.
                return task
            if any(not subtask.completed for subtask in task.subtasks):
                raise TaskConflictError("Complete all subtasks first")
            now = now_utc()
            completed = task.model_copy(
                update={"completed": True, "completed_at": now, "updated_at": now}
            )
            await self._repo.update(completed)
            return completed

    async def set_subtask_completed(
        self, task_id: str, subtask_id: str, completed: bool
    ) -> Task | None:
        """Tick or untick a subtask. Ticking the last open one also completes the task, in the same save."""
        async with self._lock:
            task = await self._repo.get(task_id)
            if task is None:
                return None
            target = next(
                (item for item in task.subtasks if item.id == subtask_id), None
            )
            if target is None:
                raise SubtaskNotFoundError(subtask_id)
            if target.completed == completed:
                # Nothing to change, so a repeated request keeps the original timestamps.
                return task
            if task.completed:
                raise TaskConflictError(
                    "Subtasks of a completed task cannot be changed"
                )

            now = now_utc()
            changed = target.model_copy(
                update={
                    "completed": completed,
                    "completed_at": now if completed else None,
                    "updated_at": now,
                }
            )
            subtasks = [
                changed if item.id == subtask_id else item for item in task.subtasks
            ]
            changes: dict = {"subtasks": subtasks, "updated_at": now}
            if all(item.completed for item in subtasks):
                changes |= {"completed": True, "completed_at": now}
            updated = task.model_copy(update=changes)
            await self._repo.update(updated)
            return updated

    async def delete_task(self, task_id: str) -> bool:
        return await self._repo.delete(task_id)

    async def _subtask_titles_for(self, title: str) -> list[str]:
        """Return 3 to 5 titles. Return [] if the AI cannot produce that, so the task is still saved."""
        for attempt in (1, 2):
            try:
                draft = await self._ai.generate_json(
                    prompts.SUBTASKS_SYSTEM,
                    prompts.subtasks_user(title),
                    SubtaskDraft,
                    SUBTASK_MAX_TOKENS,
                )
            except AIError:
                logger.warning("Subtask generation failed on attempt %d", attempt)
                continue
            titles = [item.strip() for item in draft.subtasks if item.strip()]
            if len(titles) >= MIN_SUBTASKS:
                return titles[:MAX_SUBTASKS]
            logger.warning(
                "Subtask generation returned %d items on attempt %d",
                len(titles),
                attempt,
            )
        return []


def _new_subtask(title: str, created_at: datetime) -> Subtask:
    # The AI supplies only the title. Everything else, including completed=False, is set here.
    return Subtask(
        id=str(uuid.uuid4()), title=title, created_at=created_at, updated_at=created_at
    )
