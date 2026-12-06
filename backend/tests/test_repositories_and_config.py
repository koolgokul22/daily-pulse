import asyncio
from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.ai.factory import get_ai_provider
from app.ai.providers.openrouter import OpenRouterProvider
from app.config import Settings
from app.repositories.json_repo import (
    DataFileError,
    JsonTaskRepository,
    ensure_data_files,
)
from app.schemas import Task
from tests.conftest import TZ


def _task(task_id="t1"):
    return Task(
        id=task_id,
        title="Task",
        subtasks=[],
        completed=False,
        completed_at=None,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )


def test_ensure_data_files_seeds_empty_structures(tmp_path):
    ensure_data_files(tmp_path)

    assert (tmp_path / "tasks.json").read_text(encoding="utf-8") == "[]"
    assert (tmp_path / "briefing.json").read_text(encoding="utf-8") == "{}"


def test_corrupt_file_raises_and_is_not_overwritten(tmp_path):
    path = tmp_path / "tasks.json"
    path.write_text("{not valid json", encoding="utf-8")
    repo = JsonTaskRepository(path, TZ)

    with pytest.raises(DataFileError):
        asyncio.run(repo.list())
    assert path.read_text(encoding="utf-8") == "{not valid json"


def test_atomic_write_leaves_no_temp_files_behind(tmp_path):
    ensure_data_files(tmp_path)
    repo = JsonTaskRepository(tmp_path / "tasks.json", TZ)

    asyncio.run(repo.add(_task()))

    assert sorted(p.name for p in tmp_path.iterdir()) == ["briefing.json", "tasks.json"]


def test_settings_default_to_openrouter():
    # _env_file=None ignores backend/.env, so this checks the code's default, not the local file.
    assert (
        Settings(_env_file=None, LLM_API_KEY="real-looking-key").AI_PROVIDER
        == "openrouter"
    )


def test_placeholder_key_is_rejected():
    with pytest.raises(RuntimeError):
        Settings(LLM_API_KEY="your_key_here").require_api_key()


def test_missing_key_is_rejected():
    with pytest.raises(RuntimeError):
        Settings(LLM_API_KEY="").require_api_key()


def test_unknown_provider_fails_and_lists_valid_names():
    with pytest.raises(ValueError) as error:
        get_ai_provider(Settings(AI_PROVIDER="nope", LLM_API_KEY="key"))

    assert "gemini" in str(error.value)
    assert "anthropic" in str(error.value)


def test_default_provider_is_built_without_network():
    provider = get_ai_provider(Settings(_env_file=None, LLM_API_KEY="key"))

    assert isinstance(provider, OpenRouterProvider)
    assert provider.model == "baidu/ernie-5.5-flash-preview:free"


def test_task_schema_rejects_bad_timestamps():
    with pytest.raises(ValidationError):
        Task(
            id="x",
            title="y",
            subtasks=[],
            completed=False,
            completed_at=None,
            created_at="not a date",
            updated_at=datetime.now(UTC),
        )
