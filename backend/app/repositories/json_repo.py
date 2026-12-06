"""JSON-file persistence. A SQL repository can replace these classes later without touching services."""

from __future__ import annotations

import asyncio
import json
import os
import tempfile
from datetime import date
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import TypeAdapter, ValidationError

from app.repositories.base import BriefingRepository, TaskRepository
from app.schemas import Briefing, Task
from app.timeutil import local_date


class DataFileError(RuntimeError):
    """A data file is unreadable. It is reported and never silently overwritten."""


def ensure_data_files(data_dir: Path) -> None:
    data_dir.mkdir(parents=True, exist_ok=True)
    seeds = {"tasks.json": "[]", "briefing.json": "{}"}
    for name, content in seeds.items():
        path = data_dir / name
        if not path.exists():
            path.write_text(content, encoding="utf-8")


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise DataFileError(f"{path} is corrupt ({exc}). Fix or restore it. It was not overwritten.") from exc


def _write_json_atomic(path: Path, payload: Any) -> None:
    # Write a temp file in the same folder, then swap it in. A crash mid-write never leaves a half-written file.
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as tmp:
            json.dump(payload, tmp, indent=2)
        os.replace(tmp_name, path)
    except BaseException:
        Path(tmp_name).unlink(missing_ok=True)
        raise


class JsonTaskRepository(TaskRepository):
    def __init__(self, path: Path, tz: ZoneInfo):
        self._path = path
        self._tz = tz
        # Single-process assumption: this lock serializes read-modify-write cycles.
        self._lock = asyncio.Lock()

    def _load(self) -> list[Task]:
        try:
            return TypeAdapter(list[Task]).validate_python(_read_json(self._path))
        except ValidationError as exc:
            raise DataFileError(f"{self._path} has an unexpected format: {exc}") from exc

    def _save(self, tasks: list[Task]) -> None:
        _write_json_atomic(self._path, [task.model_dump(mode="json") for task in tasks])

    async def list(self) -> list[Task]:
        return self._load()

    async def get(self, task_id: str) -> Task | None:
        return next((task for task in self._load() if task.id == task_id), None)

    async def add(self, task: Task) -> None:
        async with self._lock:
            tasks = self._load()
            tasks.append(task)
            self._save(tasks)

    async def update(self, task: Task) -> None:
        async with self._lock:
            tasks = [task if existing.id == task.id else existing for existing in self._load()]
            self._save(tasks)

    async def delete(self, task_id: str) -> bool:
        async with self._lock:
            tasks = self._load()
            remaining = [task for task in tasks if task.id != task_id]
            if len(remaining) == len(tasks):
                return False
            self._save(remaining)
            return True

    async def list_for_date(self, day: date) -> list[Task]:
        return [task for task in self._load() if self._touched_on(task, day)]

    def _touched_on(self, task: Task, day: date) -> bool:
        created_today = local_date(task.created_at, self._tz) == day
        completed_today = task.completed_at is not None and local_date(task.completed_at, self._tz) == day
        return created_today or completed_today


class JsonBriefingRepository(BriefingRepository):
    def __init__(self, path: Path):
        self._path = path

    async def get(self) -> Briefing | None:
        data = _read_json(self._path)
        if not data:
            return None
        try:
            return Briefing.model_validate(data)
        except ValidationError as exc:
            raise DataFileError(f"{self._path} has an unexpected format: {exc}") from exc

    async def save(self, briefing: Briefing) -> None:
        _write_json_atomic(self._path, briefing.model_dump(mode="json"))
