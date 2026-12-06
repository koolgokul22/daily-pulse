"""One-time conversion of tasks.json from text subtasks to subtask objects.

Stop the server first, then run from backend/:  python -m scripts.migrate_subtasks
It is safe to run twice: already-converted data is left alone.
"""

from __future__ import annotations

import copy
import shutil
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pydantic import TypeAdapter

from app.config import settings
from app.repositories.json_repo import _read_json, _write_json_atomic
from app.schemas import Task


def _convert_subtask(title: str, task: dict[str, Any]) -> dict[str, Any]:
    # A completed task must have completed subtasks. Otherwise they start unticked.
    done_at = task["completed_at"] if task["completed"] else None
    return {
        "id": str(uuid.uuid4()),
        "title": title,
        "completed": task["completed"],
        "completed_at": done_at,
        "created_at": task["created_at"],
        "updated_at": done_at or task["created_at"],
    }


def convert(tasks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    converted = copy.deepcopy(tasks)
    for task in converted:
        task.setdefault("updated_at", task["completed_at"] or task["created_at"])
        task["subtasks"] = [
            _convert_subtask(item, task) if isinstance(item, str) else item
            for item in task["subtasks"]
        ]
    return converted


def migrate_file(path: Path) -> Path | None:
    """Convert the file in place. Return the backup path, or None if nothing needed converting."""
    original = _read_json(path)
    converted = convert(original)
    if converted == original:
        return None
    # Check the result against the schema before anything on disk changes.
    TypeAdapter(list[Task]).validate_python(converted)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    backup = path.with_name(f"{path.name}.{stamp}.bak")
    shutil.copy2(path, backup)
    _write_json_atomic(path, converted)
    return backup


def main() -> None:
    path = settings.DATA_DIR / "tasks.json"
    backup = migrate_file(path)
    if backup is None:
        print(f"{path} is already up to date. Nothing changed.")
    else:
        print(f"Converted {path}. The original is saved at {backup}.")


if __name__ == "__main__":
    main()
