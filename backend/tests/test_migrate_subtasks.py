import json

import pytest
from pydantic import ValidationError

from scripts.migrate_subtasks import migrate_file

CREATED = "2026-11-28T08:30:00Z"
FINISHED = "2026-11-28T10:00:00Z"


def _old_task(task_id, subtasks, completed_at=None):
    return {
        "id": task_id,
        "title": task_id,
        "subtasks": subtasks,
        "completed": completed_at is not None,
        "completed_at": completed_at,
        "created_at": CREATED,
    }


def _write(tmp_path, payload):
    path = tmp_path / "tasks.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    return path


def test_converts_text_subtasks_and_keeps_a_backup(tmp_path):
    old = [
        _old_task("open", ["First", "Second"]),
        _old_task("done", ["Only"], completed_at=FINISHED),
    ]
    path = _write(tmp_path, old)

    backup = migrate_file(path)

    assert json.loads(backup.read_text(encoding="utf-8")) == old
    open_task, done_task = json.loads(path.read_text(encoding="utf-8"))
    assert [item["title"] for item in open_task["subtasks"]] == ["First", "Second"]
    assert open_task["updated_at"] == CREATED
    assert all(
        not item["completed"] and item["completed_at"] is None
        for item in open_task["subtasks"]
    )
    assert all(
        item["created_at"] == item["updated_at"] == CREATED
        for item in open_task["subtasks"]
    )
    # A completed task must not end up with open subtasks.
    assert done_task["updated_at"] == FINISHED
    assert done_task["subtasks"][0]["completed"] is True
    assert done_task["subtasks"][0]["completed_at"] == FINISHED


def test_running_twice_changes_nothing(tmp_path):
    path = _write(tmp_path, [_old_task("open", ["First"])])
    migrate_file(path)
    converted = path.read_text(encoding="utf-8")

    assert migrate_file(path) is None
    assert path.read_text(encoding="utf-8") == converted


def test_data_that_would_still_be_invalid_is_left_untouched(tmp_path):
    broken = _old_task("open", ["First"])
    broken["created_at"] = "not a date"
    path = _write(tmp_path, [broken])
    before = path.read_text(encoding="utf-8")

    with pytest.raises(ValidationError):
        migrate_file(path)

    assert path.read_text(encoding="utf-8") == before
    assert [item.name for item in tmp_path.iterdir()] == ["tasks.json"]
