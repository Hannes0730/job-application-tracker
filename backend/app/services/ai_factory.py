from typing import Any

import litellm

from app.core.logging import get_logger
from app.core.settings import get_settings

logger = get_logger(__name__)


def call_ai_text(provider: str, prompt: str, system_instruction: str) -> str:
    settings = get_settings()
    normalized_provider = str(provider or "").strip().lower()
    preferred_provider = normalized_provider if normalized_provider in {"gemini", "openai"} else "gemini"

    provider_map: dict[str, dict[str, Any]] = {
        "gemini": {
            "has_key": bool(settings.gemini_api_key),
            "api_key": settings.gemini_api_key,
            "model": normalize_litellm_model("gemini", settings.gemini_model),
        },
        "openai": {
            "has_key": bool(settings.openai_api_key),
            "api_key": settings.openai_api_key,
            "api_base": settings.openai_base_url,
            "model": normalize_litellm_model("openai", settings.openai_model),
        },
    }

    selected_provider = preferred_provider
    if not provider_map[selected_provider]["has_key"]:
        fallback_provider = "openai" if selected_provider == "gemini" else "gemini"
        fallback_has_key = provider_map[fallback_provider]["has_key"]

        logger.info(
            "ai.provider.fallback",
            extra={
                "service": "backend",
                "preferred_provider": selected_provider,
                "fallback_provider": fallback_provider,
                "reason": f"{selected_provider}_api_key_missing",
                "fallback_available": fallback_has_key,
            },
        )

        if not fallback_has_key:
            raise ValueError("No operational AI provider API key configured")

        selected_provider = fallback_provider

    provider_config = provider_map[selected_provider]
    completion_args = {
        "model": provider_config["model"],
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": prompt},
        ],
        "api_key": provider_config["api_key"],
        "temperature": 0.2,
    }

    if selected_provider == "openai" and provider_config.get("api_base"):
        completion_args["api_base"] = provider_config["api_base"]

    try:
        response = litellm.completion(**completion_args)
    except Exception as error:
        logger.warning(
            "ai.provider.request_failed",
            extra={"service": "backend", "provider": selected_provider, "model": provider_config["model"], "error": str(error)},
        )
        raise RuntimeError(f"{selected_provider} request failed") from error

    return str(response.choices[0].message.content or "").strip()


def normalize_litellm_model(provider: str, model: str) -> str:
    cleaned_model = str(model or "").strip()

    if "/" in cleaned_model:
        return cleaned_model

    return f"{provider}/{cleaned_model}"
