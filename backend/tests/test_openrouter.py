"""OpenRouter provider tests. The openai SDK call is stubbed, so no network and no tokens are used."""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
import openai
import pytest

from app.ai.base import AIError
from app.ai.providers.openrouter import OpenRouterProvider, REASONING_OFF
from app.repositories.json_repo import JsonTaskRepository, ensure_data_files
from app.schemas import TaskCreate
from app.services.tasks import TaskService
from tests.conftest import TZ

SECRET_KEY = "or-secret-test-key"


def _reply(text):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=text))]
    )


def _provider(replies):
    provider = OpenRouterProvider(api_key=SECRET_KEY, model="test/model")
    stub = AsyncMock(side_effect=replies)
    patch.object(provider._client.chat.completions, "create", stub).start()
    return provider, stub


@pytest.fixture(autouse=True)
def _stop_patches():
    yield
    patch.stopall()


def _api_error():
    request = httpx.Request("POST", "https://openrouter.ai/api/v1/chat/completions")
    return openai.APIError("upstream failure", request, body=None)


def test_sends_model_messages_limit_and_reasoning_off():
    provider, stub = _provider([_reply("hello")])

    text = asyncio.run(provider.generate_text("be brief", "say hi", max_tokens=40))

    assert text == "hello"
    kwargs = stub.call_args.kwargs
    assert kwargs["model"] == "test/model"
    assert kwargs["max_tokens"] == 40
    assert kwargs["messages"] == [
        {"role": "system", "content": "be brief"},
        {"role": "user", "content": "say hi"},
    ]
    assert kwargs["extra_body"] == REASONING_OFF


def test_empty_choices_raises_ai_error():
    provider, _ = _provider([SimpleNamespace(choices=[])])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))


def test_empty_content_raises_ai_error():
    provider, _ = _provider([_reply("")])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))


def test_sdk_error_becomes_ai_error_without_the_key():
    provider, _ = _provider([_api_error()])

    with pytest.raises(AIError) as error:
        asyncio.run(provider.generate_text("s", "u", 10))

    assert SECRET_KEY not in str(error.value)


def test_json_reply_is_parsed_through_shared_logic():
    from pydantic import BaseModel

    class Subtasks(BaseModel):
        subtasks: list[str]

    provider, _ = _provider([_reply('```json\n{"subtasks": ["a", "b", "c"]}\n```')])

    result = asyncio.run(provider.generate_json("s", "u", Subtasks, 10))

    assert result.subtasks == ["a", "b", "c"]


def test_task_creation_end_to_end_with_openrouter(tmp_path):
    ensure_data_files(tmp_path)
    provider, _ = _provider([_reply('{"subtasks": ["Plan", "Do", "Check"]}')])
    service = TaskService(JsonTaskRepository(tmp_path / "tasks.json", TZ), provider)

    task = asyncio.run(service.create_task(TaskCreate(title="Ship it")))

    assert [subtask.title for subtask in task.subtasks] == ["Plan", "Do", "Check"]


def test_task_creation_saves_empty_subtasks_when_openrouter_fails(tmp_path):
    ensure_data_files(tmp_path)
    provider, _ = _provider([_api_error(), _api_error()])
    service = TaskService(JsonTaskRepository(tmp_path / "tasks.json", TZ), provider)

    task = asyncio.run(service.create_task(TaskCreate(title="Still saved")))

    assert task.subtasks == []
