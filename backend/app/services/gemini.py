import json
from urllib import request

from app.core.settings import get_settings


def call_gemini_text(prompt: str, system_instruction: str = "") -> str:
    settings = get_settings()
    endpoint = f"{settings.gemini_base_url.rstrip('/')}/v1beta/interactions"
    body = {
        "model": settings.gemini_model,
        "input": prompt,
    }

    if system_instruction:
        body["system_instruction"] = system_instruction

    gemini_request = request.Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": settings.gemini_api_key,
        },
        method="POST",
    )

    with request.urlopen(gemini_request, timeout=20) as response:
        raw_response = json.loads(response.read().decode("utf-8"))

    return extract_interaction_text(raw_response)


def extract_interaction_text(raw_response: dict) -> str:
    for step in reversed(raw_response.get("steps", [])):
        for item in step.get("content", []):
            text = item.get("text")

            if text:
                return str(text).strip()

    return ""
