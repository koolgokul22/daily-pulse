"""Anthropic provider. The only module that imports `anthropic`."""

from __future__ import annotations

import logging
import time

import anthropic

from app.ai.base import AIError, AIProvider

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 30.0
MAX_RETRIES = 1  # the SDK retries transient errors this many times


class AnthropicProvider(AIProvider):
    def __init__(self, api_key: str, model: str):
        super().__init__(api_key, model)
        self._client = anthropic.AsyncAnthropic(api_key=api_key, timeout=TIMEOUT_SECONDS, max_retries=MAX_RETRIES)

    async def generate_text(self, system: str, user: str, max_tokens: int) -> str:
        started = time.perf_counter()
        try:
            message = await self._client.messages.create(
                model=self.model,
                max_tokens=max_tokens,
                system=system,
                messages=[{"role": "user", "content": user}],
            )
        except anthropic.APIError as exc:
            raise AIError("Anthropic call failed") from exc

        logger.info("AI call provider=anthropic model=%s latency=%.2fs", self.model, time.perf_counter() - started)
        text = "".join(block.text for block in message.content if block.type == "text")
        if not text:
            raise AIError("Anthropic returned an empty reply")
        return text
