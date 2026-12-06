import asyncio

from app.repositories.json_repo import JsonTaskRepository, ensure_data_files
from app.schemas import TaskCreate
from app.services.tasks import TaskService
from tests.conftest import TZ
from tests.fakes import FakeProvider

THREE_SUBTASKS = '{"subtasks": ["Outline it", "Draft it", "Review it"]}'


def _create(client):
    return client.post("/tasks", json={"title": "Write report"}).json()


def _tick(client, task, index, completed=True):
    url = f"/tasks/{task['id']}/subtasks/{task['subtasks'][index]['id']}"
    return client.patch(url, json={"completed": completed})


def test_new_subtasks_start_open_with_their_own_id_and_the_task_timestamps(make_client):
    client, _ = make_client([THREE_SUBTASKS])

    task = _create(client)

    assert len({subtask["id"] for subtask in task["subtasks"]}) == 3
    for subtask in task["subtasks"]:
        assert subtask["completed"] is False
        assert subtask["completed_at"] is None
        assert subtask["created_at"] == subtask["updated_at"] == task["created_at"]
    assert task["updated_at"] == task["created_at"]


def test_ticking_one_subtask_saves_it_and_leaves_the_task_open(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)

    updated = _tick(client, task, 0).json()

    first = updated["subtasks"][0]
    assert first["completed"] is True
    assert first["completed_at"] == first["updated_at"] == updated["updated_at"]
    assert updated["completed"] is False
    assert updated["completed_at"] is None
    assert client.get("/tasks").json() == [updated]


def test_ticking_the_last_open_subtask_completes_the_task_at_the_same_moment(
    make_client,
):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)
    _tick(client, task, 0)
    _tick(client, task, 1)

    done = _tick(client, task, 2).json()

    assert done["completed"] is True
    assert done["completed_at"] == done["subtasks"][2]["completed_at"]
    assert client.get("/tasks").json() == [done]


def test_a_subtask_can_be_unticked_while_the_task_is_open(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)
    _tick(client, task, 0)

    subtask = _tick(client, task, 0, completed=False).json()["subtasks"][0]

    assert subtask["completed"] is False
    assert subtask["completed_at"] is None


def test_repeating_a_tick_keeps_the_original_timestamps(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)

    first = _tick(client, task, 0).json()
    second = _tick(client, task, 0).json()

    assert second == first


def test_subtasks_of_a_completed_task_cannot_be_changed(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)
    for index in range(3):
        done = _tick(client, task, index).json()

    refused = _tick(client, task, 0, completed=False)

    assert refused.status_code == 409
    assert refused.json() == {
        "detail": "Subtasks of a completed task cannot be changed"
    }
    # Retrying the confirming request is harmless.
    assert _tick(client, task, 2).json() == done


def test_a_task_with_open_subtasks_cannot_be_completed_directly(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)
    _tick(client, task, 0)

    response = client.put(f"/tasks/{task['id']}/complete")

    assert response.status_code == 409
    assert response.json() == {"detail": "Complete all subtasks first"}
    assert client.get("/tasks").json()[0]["completed"] is False


def test_a_task_without_subtasks_can_be_completed_directly(make_client):
    client, _ = make_client(['{"subtasks": []}', '{"subtasks": []}'])
    task = _create(client)

    done = client.put(f"/tasks/{task['id']}/complete").json()

    assert done["completed"] is True
    assert done["completed_at"] == done["updated_at"]


def test_unknown_ids_return_404(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)

    unknown_task = client.patch("/tasks/nope/subtasks/nope", json={"completed": True})
    unknown_subtask = client.patch(
        f"/tasks/{task['id']}/subtasks/nope", json={"completed": True}
    )

    assert (unknown_task.status_code, unknown_task.json()["detail"]) == (
        404,
        "Task not found",
    )
    assert (unknown_subtask.status_code, unknown_subtask.json()["detail"]) == (
        404,
        "Subtask not found",
    )


def test_invalid_update_bodies_are_rejected(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task = _create(client)
    url = f"/tasks/{task['id']}/subtasks/{task['subtasks'][0]['id']}"

    for body in (
        {},
        {"completed": "yes"},
        {"completed": 1},
        {"completed": True, "title": "New"},
    ):
        assert client.patch(url, json=body).status_code == 422, body


class SlowRepository(JsonTaskRepository):
    """Yields between reading and writing, as a database repository would."""

    async def get(self, task_id):
        task = await super().get(task_id)
        await asyncio.sleep(0.01)
        return task


def test_simultaneous_ticks_do_not_overwrite_each_other(tmp_path):
    ensure_data_files(tmp_path)
    service = TaskService(
        SlowRepository(tmp_path / "tasks.json", TZ), FakeProvider([THREE_SUBTASKS])
    )

    async def scenario():
        task = await service.create_task(TaskCreate(title="Write report"))
        await asyncio.gather(
            *(
                service.set_subtask_completed(task.id, item.id, True)
                for item in task.subtasks
            )
        )
        return (await service.list_tasks())[0]

    saved = asyncio.run(scenario())

    assert [item.completed for item in saved.subtasks] == [True, True, True]
    assert saved.completed is True
