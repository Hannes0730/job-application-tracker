import json
from urllib import request

from typing import Any

from app.core.settings import get_settings


def call_gemini_text(
    prompt: str,
    system_instruction: str = "",
    generation_config: dict[str, Any] | None = None,
    timeout_seconds: int = 60,
) -> str:
    settings = get_settings()
    endpoint = f"{settings.gemini_base_url.rstrip('/')}/v1beta/interactions"
    body = {
        "model": settings.gemini_model,
        "input": prompt,
    }

    if system_instruction:
        body["system_instruction"] = system_instruction

    if generation_config:
        body["generation_config"] = generation_config

    gemini_request = request.Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": settings.gemini_api_key,
        },
        method="POST",
    )

    with request.urlopen(gemini_request, timeout=timeout_seconds) as response:
        raw_response = json.loads(response.read().decode("utf-8"))

    return extract_interaction_text(raw_response)


def extract_interaction_text(raw_response: dict) -> str:
    output_text = raw_response.get("output_text")

    if output_text:
        return str(output_text).strip()

    for step in reversed(raw_response.get("steps", [])):
        for item in step.get("content", []):
            text = item.get("text")

            if text:
                return str(text).strip()

    return ""
