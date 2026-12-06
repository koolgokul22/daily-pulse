from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.dependencies import get_briefing_service, get_insights_service, get_standup_service, get_task_service
from app.repositories.json_repo import JsonBriefingRepository, JsonTaskRepository, ensure_data_files
from app.services.briefing import BriefingService
from app.services.insights import InsightsService
from app.services.standup import StandupService
from app.services.tasks import TaskService
from main import app
from tests.fakes import FakeProvider

TZ = ZoneInfo("Asia/Kolkata")


def _const(value):
    # A dependency override that takes no arguments, so FastAPI does not read extra parameters.
    return lambda: value


@pytest.fixture
def make_client(tmp_path):
    """Build a TestClient with a fresh data folder and a scripted fake AI provider."""

    def _make(replies):
        ensure_data_files(tmp_path)
        ai = FakeProvider(replies)
        task_repo = JsonTaskRepository(tmp_path / "tasks.json", TZ)
        briefing_repo = JsonBriefingRepository(tmp_path / "briefing.json")
        app.dependency_overrides[get_task_service] = _const(TaskService(task_repo, ai))
        app.dependency_overrides[get_briefing_service] = _const(BriefingService(briefing_repo, ai, TZ))
        app.dependency_overrides[get_standup_service] = _const(StandupService(task_repo, ai, TZ))
        app.dependency_overrides[get_insights_service] = _const(InsightsService(task_repo, ai, TZ))
        return TestClient(app), ai

    yield _make
    app.dependency_overrides.clear()
