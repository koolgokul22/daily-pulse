from app.ai.base import AIError

THREE_SUBTASKS = '{"subtasks": ["Outline it", "Draft it", "Review it"]}'


def _create(client, title="Write report"):
    return client.post("/tasks", json={"title": title})


def test_create_task_saves_trimmed_title_and_subtasks(make_client):
    client, _ = make_client(
        ['{"subtasks": ["Outline it", "Draft it", "Review it", "Send it"]}']
    )

    response = client.post("/tasks", json={"title": "  Write report  "})

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Write report"
    assert len(body["subtasks"]) == 4
    assert body["completed"] is False
    assert client.get("/tasks").json()[0]["id"] == body["id"]


def test_retries_when_fewer_than_three_subtasks_and_truncates_to_five(make_client):
    six = '{"subtasks": ["a", "b", "c", "d", "e", "f"]}'
    client, ai = make_client(['{"subtasks": ["only one"]}', six])

    response = _create(client)

    assert response.status_code == 201
    assert len(response.json()["subtasks"]) == 5
    assert ai.calls == 2


def test_ai_failure_still_saves_the_task_with_empty_subtasks(make_client):
    client, _ = make_client([AIError("down"), AIError("down")])

    response = _create(client)

    assert response.status_code == 201
    assert response.json()["subtasks"] == []


def test_blank_title_is_rejected(make_client):
    client, ai = make_client([])

    assert client.post("/tasks", json={"title": "   "}).status_code == 422
    assert ai.calls == 0


def test_title_over_200_characters_is_rejected(make_client):
    client, _ = make_client([])

    assert client.post("/tasks", json={"title": "x" * 201}).status_code == 422


def test_extra_fields_are_rejected(make_client):
    client, _ = make_client([])

    assert (
        client.post("/tasks", json={"title": "ok", "completed": True}).status_code
        == 422
    )


def test_complete_is_idempotent_and_keeps_original_timestamp(make_client):
    client, _ = make_client(['{"subtasks": []}', '{"subtasks": []}'])
    task_id = _create(client).json()["id"]

    first = client.put(f"/tasks/{task_id}/complete").json()
    second = client.put(f"/tasks/{task_id}/complete").json()

    assert first["completed"] is True
    assert second["completed_at"] == first["completed_at"]


def test_unknown_id_returns_404(make_client):
    client, _ = make_client([])

    assert client.put("/tasks/does-not-exist/complete").status_code == 404
    assert client.delete("/tasks/does-not-exist").status_code == 404


def test_delete_returns_204_and_removes_task(make_client):
    client, _ = make_client([THREE_SUBTASKS])
    task_id = _create(client).json()["id"]

    assert client.delete(f"/tasks/{task_id}").status_code == 204
    assert client.get("/tasks").json() == []
