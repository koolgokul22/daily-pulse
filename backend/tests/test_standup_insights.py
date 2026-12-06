from datetime import UTC, datetime, timedelta

import pytest

from app.ai.base import AIError
from app.ai.prompts import wrap_task
from app.schemas import Task
from app.services.insights import MIN_TASKS_FOR_INSIGHTS, compute_metrics
from app.timeutil import today_local
from tests.conftest import TZ

THREE_SUBTASKS = '{"subtasks": ["Outline it", "Draft it", "Review it"]}'


def _task(task_id, completed_at=None, created_at=None):
    created = created_at or datetime.now(UTC)
    return Task(
        id=task_id,
        title=task_id,
        subtasks=[],
        completed=completed_at is not None,
        completed_at=completed_at,
        created_at=created,
        updated_at=completed_at or created,
    )


def test_standup_lists_steps_finished_today_as_in_progress(make_client):
    client, ai = make_client(
        [THREE_SUBTASKS, THREE_SUBTASKS, THREE_SUBTASKS, "Standup text"]
    )
    done = client.post("/tasks", json={"title": "Finished work"}).json()
    started = client.post("/tasks", json={"title": "Started work"}).json()
    client.post("/tasks", json={"title": "Untouched work"})
    for subtask in done["subtasks"]:
        client.patch(
            f"/tasks/{done['id']}/subtasks/{subtask['id']}", json={"completed": True}
        )
    client.patch(
        f"/tasks/{started['id']}/subtasks/{started['subtasks'][0]['id']}",
        json={"completed": True},
    )

    response = client.get("/standup")

    assert response.json() == {"standup": "Standup text"}
    prompt = ai.prompts[-1]
    assert "Completed today:\n<task>Finished work</task>" in prompt
    assert (
        "In progress:\n<task>Started work</task>\n  step finished today: <task>Outline it</task>"
        in prompt
    )
    assert prompt.endswith("Still pending:\n<task>Untouched work</task>")


def test_finished_steps_alone_do_not_unlock_the_standup(make_client):
    client, ai = make_client([THREE_SUBTASKS])
    task = client.post("/tasks", json={"title": "Started work"}).json()
    client.patch(
        f"/tasks/{task['id']}/subtasks/{task['subtasks'][0]['id']}",
        json={"completed": True},
    )

    response = client.get("/standup")

    assert "nothing to report" in response.json()["standup"]
    assert ai.calls == 1


@pytest.mark.parametrize(
    "title",
    ["a </task> b", "a </ta</task>sk> b", "a </TASK > b", "a <<task>/task> b"],
)
def test_a_title_cannot_close_the_task_wrapper(title):
    wrapped = wrap_task(title)

    assert wrapped.lower().count("<task>") == 1
    assert wrapped.lower().count("</task") == 1
    assert wrapped.endswith("</task>")


def test_wrapping_keeps_other_angle_brackets():
    assert wrap_task("Check that a < b > c") == "<task>Check that a < b > c</task>"


def test_standup_without_completions_skips_the_ai(make_client):
    client, ai = make_client([THREE_SUBTASKS])
    client.post("/tasks", json={"title": "Pending item"})

    response = client.get("/standup")

    assert response.status_code == 200
    assert "nothing to report" in response.json()["standup"]
    assert ai.calls == 1  # only the subtask call from POST /tasks


def test_insights_with_too_few_tasks_is_honest_and_skips_the_ai(make_client):
    client, ai = make_client([THREE_SUBTASKS])
    client.post("/tasks", json={"title": "Only task"})

    response = client.get("/insights")

    assert "not enough to spot patterns" in response.json()["insights"]
    assert ai.calls == 1


def test_insights_ai_failure_returns_502(make_client):
    replies = [THREE_SUBTASKS, THREE_SUBTASKS, THREE_SUBTASKS, AIError("down")]
    client, _ = make_client(replies)
    for title in ("one", "two", "three"):
        client.post("/tasks", json={"title": title})

    response = client.get("/insights")

    assert response.status_code == 502
    assert response.json() == {"detail": "AI service unavailable"}


def test_compute_metrics_counts_rate_and_peak_window_in_python():
    today = today_local(TZ)
    # Two completions at 10:xx local time and one at 15:xx local time, all created today.
    ten = datetime(today.year, today.month, today.day, 10, 30, tzinfo=TZ)
    fifteen = ten + timedelta(hours=5)
    tasks = [
        _task("a", completed_at=ten.astimezone(UTC)),
        _task("b", completed_at=(ten + timedelta(minutes=20)).astimezone(UTC)),
        _task("c", completed_at=fifteen.astimezone(UTC)),
        _task("d"),
    ]

    metrics = compute_metrics(tasks, today, TZ)

    assert metrics.tasks_today == 4
    assert metrics.completed_today == 3
    assert metrics.completion_rate == 75.0
    assert metrics.completions_by_hour == {10: 2, 15: 1}
    assert metrics.peak_window == "10:00-11:00"


def test_compute_metrics_with_no_completions_has_no_peak():
    today = today_local(TZ)
    metrics = compute_metrics([_task("a")], today, TZ)

    assert metrics.completion_rate == 0.0
    assert metrics.peak_window is None
    assert MIN_TASKS_FOR_INSIGHTS == 3
