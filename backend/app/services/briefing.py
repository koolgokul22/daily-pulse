"""Daily briefing: generated once per local day, then reused."""

from __future__ import annotations

from __future__ import annotations

import asyncio
import logging
import re
from datetime import date
from zoneinfo import ZoneInfo

from app.ai import prompts
from app.ai.base import AIError, AIProvider
from app.repositories.base import BriefingRepository
from app.schemas import Briefing, BriefingDraft
from app.timeutil import today_local

logger = logging.getLogger(__name__)

MAX_MESSAGE_WORDS = 49  # "under 50 words"
BRIEFING_MAX_TOKENS = 400
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


def count_words(text: str) -> int:
    return len(text.split())


def truncate_to_word_limit(text: str, limit: int = MAX_MESSAGE_WORDS) -> str:
    """Cut at the last full sentence that fits. If even the first sentence is too long, cut at the word limit."""
    if count_words(text) <= limit:
        return text
    kept: list[str] = []
    for sentence in _SENTENCE_END.split(text.strip()):
        if count_words(" ".join(kept + [sentence])) > limit:
            break
        kept.append(sentence)
    if kept:
        return " ".join(kept)
    return " ".join(text.split()[:limit])


class BriefingService:
    def __init__(self, repo: BriefingRepository, ai: AIProvider, tz: ZoneInfo):
        self._repo = repo
        self._ai = ai
        self._tz = tz
        # Stops two first requests on the same day from both generating a briefing.
        self._lock = asyncio.Lock()

    async def get_briefing(self) -> Briefing:
        today = today_local(self._tz)
        async with self._lock:
            cached = await self._repo.get()
            if cached is not None and cached.date == today:
                return cached
            briefing = await self._generate(today)
            await self._repo.save(briefing)
            return briefing

    async def _generate(self, today: date) -> Briefing:
        draft = await self._draft(today)
        message = draft.message
        if count_words(message) > MAX_MESSAGE_WORDS:
            logger.info("Briefing message too long; retrying once")
            try:
                message = (await self._draft(today)).message
            except AIError:
                pass  # fall back to truncating the first attempt
        return Briefing(
            date=today,
            quote=draft.quote.strip(),
            focus_tip=draft.focus_tip.strip(),
            message=truncate_to_word_limit(message.strip()),
        )

    async def _draft(self, today: date) -> BriefingDraft:
        return await self._ai.generate_json(
            prompts.BRIEFING_SYSTEM,
            prompts.briefing_user(today.isoformat()),
            BriefingDraft,
            BRIEFING_MAX_TOKENS,
        )
