"""Picks the AI provider named in settings.

To add a provider: write its class in ai/providers/, then add one line to PROVIDERS.
"""

from __future__ import annotations

from app.ai.base import AIProvider
from app.ai.providers.anthropic import AnthropicProvider
from app.ai.providers.gemini import GeminiProvider
from app.ai.providers.openrouter import OpenRouterProvider
from app.config import Settings

PROVIDERS: dict[str, type[AIProvider]] = {
    "openrouter": OpenRouterProvider,
    "gemini": GeminiProvider,
    "anthropic": AnthropicProvider,
}


def get_ai_provider(settings: Settings) -> AIProvider:
    provider_cls = PROVIDERS.get(settings.AI_PROVIDER)
    if provider_cls is None:
        valid = ", ".join(sorted(PROVIDERS))
        raise ValueError(
            f"Unknown AI_PROVIDER '{settings.AI_PROVIDER}'. Valid values: {valid}"
        )
    return provider_cls(api_key=settings.LLM_API_KEY, model=settings.MODEL_NAME)
