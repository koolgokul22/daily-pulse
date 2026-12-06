"""FastAPI entry point. Wiring only: no business logic lives here."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.ai.factory import get_ai_provider
from app.config import settings
from app.errors import register_error_handlers
from app.repositories.json_repo import JsonBriefingRepository, JsonTaskRepository, ensure_data_files
from app.routers import briefing, insights, standup, tasks
from app.services.briefing import BriefingService
from app.services.insights import InsightsService
from app.services.standup import StandupService
from app.services.tasks import TaskService

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.require_api_key()  # fails fast if the key is missing or still the placeholder
    ensure_data_files(settings.DATA_DIR)

    tz = settings.timezone
    task_repo = JsonTaskRepository(settings.DATA_DIR / "tasks.json", tz)
    briefing_repo = JsonBriefingRepository(settings.DATA_DIR / "briefing.json")
    ai = get_ai_provider(settings)  # fails fast on an unknown AI_PROVIDER

    # Read both files once, so a corrupt file stops startup instead of failing on the first request.
    await task_repo.list()
    await briefing_repo.get()

    # Built once so the briefing lock is shared by every request.
    app.state.task_service = TaskService(task_repo, ai)
    app.state.briefing_service = BriefingService(briefing_repo, ai, tz)
    app.state.standup_service = StandupService(task_repo, ai, tz)
    app.state.insights_service = InsightsService(task_repo, ai, tz)
    logger.info("Started with AI provider=%s model=%s", settings.AI_PROVIDER, settings.MODEL_NAME)
    yield


app = FastAPI(title="DailyPulse API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_error_handlers(app)

for router in (tasks.router, briefing.router, standup.router, insights.router):
    app.include_router(router)
