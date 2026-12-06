"""OpenRouter provider (OpenAI-compatible API via the openai SDK). The only module that imports `openai`."""

from __future__ import annotations

import logging
import time

import openai

from app.ai.base import AIError, AIProvider

logger = logging.getLogger(__name__)

BASE_URL = "https://openrouter.ai/api/v1"
TIMEOUT_SECONDS = 30.0
MAX_RETRIES = 1  # the SDK retries transient errors this many times
# Some models reason before answering, which is slow. This turns that off where the model supports it.
REASONING_OFF = {"reasoning": {"effort": "none"}}


class OpenRouterProvider(AIProvider):
    def __init__(self, api_key: str, model: str):
        super().__init__(api_key, model)
        self._client = openai.AsyncOpenAI(
            api_key=api_key,
            base_url=BASE_URL,
            timeout=TIMEOUT_SECONDS,
            max_retries=MAX_RETRIES,
        )

    async def generate_text(self, system: str, user: str, max_tokens: int) -> str:
        started = time.perf_counter()
        try:
            completion = await self._client.chat.completions.create(
                model=self.model,
                max_tokens=max_tokens,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                extra_body=REASONING_OFF,
            )
        except openai.APIError as exc:
            raise AIError("OpenRouter call failed") from exc

        logger.info(
            "AI call provider=openrouter model=%s latency=%.2fs",
            self.model,
            time.perf_counter() - started,
        )
        text = completion.choices[0].message.content if completion.choices else None
        if not text:
            raise AIError("OpenRouter returned an empty reply")
        return text
