"""Tests for the AI code with the SDK calls stubbed. No network and no tokens are used.

The provider code (request building, retries, error mapping, JSON parsing) runs for real.
Only the SDK method that would make the HTTP call is replaced with a stub.
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import anthropic
import httpx
import pytest
from google.genai import errors as genai_errors
from pydantic import BaseModel

from app.ai.base import AIError, AIProvider
from app.ai.providers.anthropic import AnthropicProvider
from app.ai.providers.gemini import GeminiProvider
from app.repositories.json_repo import JsonTaskRepository
from app.services.tasks import TaskService
from app.schemas import TaskCreate
from tests.conftest import TZ

SECRET_KEY = "super-secret-test-key"


class Subtasks(BaseModel):
    subtasks: list[str]


def _gemini_reply(text):
    return SimpleNamespace(text=text)


def _gemini_provider(replies):
    """A GeminiProvider whose SDK call returns or raises the given items in order."""
    provider = GeminiProvider(api_key=SECRET_KEY, model="test-model")
    stub = AsyncMock(side_effect=replies)
    patch.object(provider._client.aio.models, "generate_content", stub).start()
    return provider, stub


def _anthropic_provider(replies):
    provider = AnthropicProvider(api_key=SECRET_KEY, model="test-model")
    stub = AsyncMock(side_effect=replies)
    patch.object(provider._client.messages, "create", stub).start()
    return provider, stub


@pytest.fixture(autouse=True)
def _stop_patches():
    yield
    patch.stopall()


def _server_error(code=500):
    return genai_errors.ServerError(code, {"error": {"message": "boom"}}, None)


def _client_error(code):
    return genai_errors.ClientError(code, {"error": {"message": "bad request"}}, None)


# ---------------------------------------------------------------- Gemini


def test_gemini_sends_model_system_and_token_limit_and_returns_text():
    provider, stub = _gemini_provider([_gemini_reply("hello there")])

    text = asyncio.run(provider.generate_text("be brief", "say hi", max_tokens=50))

    assert text == "hello there"
    kwargs = stub.call_args.kwargs
    assert kwargs["model"] == "test-model"
    assert kwargs["contents"] == "say hi"
    assert kwargs["config"].system_instruction == "be brief"
    assert kwargs["config"].max_output_tokens == 50


def test_gemini_empty_reply_raises_ai_error():
    provider, _ = _gemini_provider([_gemini_reply("")])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))


def test_gemini_retries_once_on_server_error_then_succeeds():
    provider, stub = _gemini_provider([_server_error(503), _gemini_reply("recovered")])

    assert asyncio.run(provider.generate_text("s", "u", 10)) == "recovered"
    assert stub.await_count == 2


def test_gemini_gives_up_after_two_server_errors():
    provider, stub = _gemini_provider([_server_error(500), _server_error(500)])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))
    assert stub.await_count == 2


def test_gemini_retries_rate_limit_429():
    provider, stub = _gemini_provider([_client_error(429), _gemini_reply("ok")])

    assert asyncio.run(provider.generate_text("s", "u", 10)) == "ok"
    assert stub.await_count == 2


def test_gemini_bad_request_is_not_retried():
    provider, stub = _gemini_provider([_client_error(400), _gemini_reply("never used")])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))
    assert stub.await_count == 1


def test_gemini_network_error_retried_once():
    provider, stub = _gemini_provider(
        [ConnectionError("network down"), _gemini_reply("ok")]
    )

    assert asyncio.run(provider.generate_text("s", "u", 10)) == "ok"
    assert stub.await_count == 2


def test_gemini_error_message_never_contains_the_api_key():
    provider, _ = _gemini_provider([_client_error(400)])

    with pytest.raises(AIError) as error:
        asyncio.run(provider.generate_text("s", "u", 10))

    assert SECRET_KEY not in str(error.value)


# ---------------------------------------------------------- Anthropic


def _anthropic_message(*texts):
    blocks = [SimpleNamespace(type="text", text=t) for t in texts]
    return SimpleNamespace(content=blocks)


def test_anthropic_sends_request_and_joins_text_blocks():
    provider, stub = _anthropic_provider([_anthropic_message("part one ", "part two")])

    text = asyncio.run(provider.generate_text("be brief", "say hi", max_tokens=40))

    assert text == "part one part two"
    kwargs = stub.call_args.kwargs
    assert kwargs["model"] == "test-model"
    assert kwargs["max_tokens"] == 40
    assert kwargs["system"] == "be brief"
    assert kwargs["messages"] == [{"role": "user", "content": "say hi"}]


def test_anthropic_api_error_becomes_ai_error_without_the_key():
    request = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    api_error = anthropic.APIError("upstream failure", request, body=None)
    provider, _ = _anthropic_provider([api_error])

    with pytest.raises(AIError) as error:
        asyncio.run(provider.generate_text("s", "u", 10))

    assert SECRET_KEY not in str(error.value)


def test_anthropic_empty_reply_raises_ai_error():
    provider, _ = _anthropic_provider([_anthropic_message()])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_text("s", "u", 10))


# ----------------------------------------------- shared JSON handling


class ScriptedText(AIProvider):
    """Minimal provider for testing the shared generate_json logic."""

    def __init__(self, replies):
        super().__init__(api_key="k", model="m")
        self._replies = list(replies)
        self.calls = 0

    async def generate_text(self, system, user, max_tokens):
        self.calls += 1
        return self._replies.pop(0)


def test_generate_json_strips_code_fences():
    provider = ScriptedText(['```json\n{"subtasks": ["a", "b", "c"]}\n```'])

    result = asyncio.run(provider.generate_json("s", "u", Subtasks, 10))

    assert result.subtasks == ["a", "b", "c"]


def test_generate_json_retries_once_after_bad_json():
    provider = ScriptedText(["not json at all", '{"subtasks": ["a"]}'])

    result = asyncio.run(provider.generate_json("s", "u", Subtasks, 10))

    assert result.subtasks == ["a"]
    assert provider.calls == 2


def test_generate_json_fails_after_two_bad_replies():
    provider = ScriptedText(["nope", "still nope"])

    with pytest.raises(AIError):
        asyncio.run(provider.generate_json("s", "u", Subtasks, 10))
    assert provider.calls == 2


# -------------------------------------------- end to end, no network


def test_task_creation_uses_gemini_provider_end_to_end(tmp_path):
    """POST /tasks logic with the real Gemini provider and a stubbed SDK call."""
    from app.repositories.json_repo import ensure_data_files

    ensure_data_files(tmp_path)
    provider, stub = _gemini_provider(
        [_gemini_reply('{"subtasks": ["Plan", "Do", "Check"]}')]
    )
    service = TaskService(JsonTaskRepository(tmp_path / "tasks.json", TZ), provider)

    task = asyncio.run(service.create_task(TaskCreate(title="Ship the feature")))

    assert [subtask.title for subtask in task.subtasks] == ["Plan", "Do", "Check"]
    assert "<task>Ship the feature</task>" in stub.call_args.kwargs["contents"]


def test_task_creation_saves_empty_subtasks_when_gemini_fails(tmp_path):
    from app.repositories.json_repo import ensure_data_files

    ensure_data_files(tmp_path)
    provider, _ = _gemini_provider([_client_error(400), _client_error(400)])
    service = TaskService(JsonTaskRepository(tmp_path / "tasks.json", TZ), provider)

    task = asyncio.run(service.create_task(TaskCreate(title="Still saved")))

    assert task.subtasks == []
