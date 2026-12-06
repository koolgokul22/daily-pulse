"""FastAPI dependencies. Services are built once at startup in main.py and read from app.state."""

from fastapi import Request

from app.services.briefing import BriefingService
from app.services.insights import InsightsService
from app.services.standup import StandupService
from app.services.tasks import TaskService


def get_task_service(request: Request) -> TaskService:
    return request.app.state.task_service


def get_briefing_service(request: Request) -> BriefingService:
    return request.app.state.briefing_service


def get_standup_service(request: Request) -> StandupService:
    return request.app.state.standup_service


def get_insights_service(request: Request) -> InsightsService:
    return request.app.state.insights_service
