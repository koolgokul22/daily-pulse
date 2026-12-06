"""The provider interface (Strategy pattern). Services depend on this file only."""

from __future__ import annotations

import logging
import re
from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_CODE_FENCE = re.compile(r"^```[a-zA-Z]*\s*|\s*```$")


class AIError(Exception):
    """Any AI failure. It carries no SDK details, so nothing sensitive reaches clients."""


def strip_code_fences(text: str) -> str:
    return _CODE_FENCE.sub("", text.strip()).strip()


class AIProvider(ABC):
    """Subclasses implement generate_text. JSON parsing and its retry are shared here."""

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    @abstractmethod
    async def generate_text(self, system: str, user: str, max_tokens: int) -> str:
        """Return the model's text. Raise AIError on any failure."""

    async def generate_json(self, system: str, user: str, schema: type[T], max_tokens: int) -> T:
        """Ask for JSON, parse it into `schema`, and retry once if the reply does not parse."""
        instruction = system + "\nRespond with JSON only. No markdown."
        last_error: Exception | None = None
        for _ in range(2):
            raw = await self.generate_text(instruction, user, max_tokens)
            try:
                return schema.model_validate_json(strip_code_fences(raw))
            except ValueError as exc:  # pydantic's ValidationError is a ValueError
                last_error = exc
                logger.warning("AI reply did not match %s; retrying once", schema.__name__)
        raise AIError("AI returned invalid JSON") from last_error
