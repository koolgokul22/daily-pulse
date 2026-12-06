import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.ai.base import AIError

logger = logging.getLogger(__name__)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AIError)
    async def ai_error_handler(request: Request, exc: AIError) -> JSONResponse:
        # Details stay in the server log. The client gets only the generic message.
        logger.warning("AI call failed for %s", request.url.path)
        return JSONResponse(status_code=502, content={"detail": "AI service unavailable"})
