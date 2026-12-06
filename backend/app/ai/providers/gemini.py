"""Gemini provider (Google Gen AI SDK). The only module that imports google.genai."""

from __future__ import annotations

import logging
import time

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.ai.base import AIError, AIProvider

logger = logging.getLogger(__name__)

TIMEOUT_MS = 30_000  # the Gemini SDK takes milliseconds


class GeminiProvider(AIProvider):
    def __init__(self, api_key: str, model: str):
        super().__init__(api_key, model)
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=TIMEOUT_MS))

    async def generate_text(self, system: str, user: str, max_tokens: int) -> str:
        config = types.GenerateContentConfig(system_instruction=system, max_output_tokens=max_tokens)
        started = time.perf_counter()
        response = None
        for attempt in (1, 2):  # one retry on transient errors
            try:
                response = await self._client.aio.models.generate_content(
                    model=self.model, contents=user, config=config
                )
                break
            except (genai_errors.ServerError, genai_errors.ClientError) as exc:
                transient = isinstance(exc, genai_errors.ServerError) or exc.code == 429
                if attempt == 2 or not transient:
                    raise AIError(f"Gemini call failed (code {exc.code})") from exc
            except Exception as exc:  # network or timeout errors from the SDK
                if attempt == 2:
                    raise AIError("Gemini call failed") from exc

        logger.info("AI call provider=gemini model=%s latency=%.2fs", self.model, time.perf_counter() - started)
        text = response.text if response else None
        if not text:
            raise AIError("Gemini returned an empty reply")
        return text
