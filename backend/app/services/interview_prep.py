import json
from typing import Any
from urllib.error import URLError

from psycopg.types.json import Jsonb

from app.core.db import db_connection
from app.core.logging import get_logger
from app.core.settings import get_settings
from app.services.gemini import call_gemini_text

logger = get_logger(__name__)
TECHNICAL_QUESTION_LIMIT = 6
BEHAVIORAL_QUESTION_LIMIT = 4
TOTAL_QUESTION_LIMIT = TECHNICAL_QUESTION_LIMIT + BEHAVIORAL_QUESTION_LIMIT


def ensure_interview_prep_for_job(job_id: str, event_source: str) -> dict[str, Any] | None:
    with db_connection() as connection:
        row = connection.execute(
            """
            SELECT
                id,
                title,
                company_name,
                description,
                interview_prep_json,
                status
            FROM jobs
            WHERE id = %s
            """,
            (job_id,),
        ).fetchone()

    if row is None:
        return None

    job = dict(row)

    if str(job.get("status") or "").strip().lower() != "interviewing":
        return None

    if job.get("interview_prep_json") not in (None, {}, []):
        return job

    prep = generate_interview_prep(job)

    if not prep:
        return None

    with db_connection() as connection:
        updated_row = connection.execute(
            """
            UPDATE jobs
            SET interview_prep_json = %s, updated_at = NOW()
            WHERE id = %s
            RETURNING
                id,
                title,
                company_name,
                location,
                source_platform,
                source_url,
                description,
                work_arrangement,
                work_arrangement_note,
                primary_tech_stack,
                experience_required_years,
                salary_metadata,
                tracked_email_rule,
                interview_prep_json,
                resume_tweaks_json,
                harvard_resume_json,
                status,
                created_at,
                updated_at
            """,
            (Jsonb(prep), job_id),
        ).fetchone()

    if updated_row is None:
        return None

    updated_job = dict(updated_row)
    logger.info(
        "job.interview_prep.generated",
        extra={
            "service": "backend",
            "event_source": event_source,
            "job_id": str(updated_job["id"]),
            "job_title": updated_job["title"],
        },
    )
    return updated_job


def generate_interview_prep(job: dict[str, Any]) -> dict[str, Any] | None:
    settings = get_settings()
    title = str(job.get("title") or "").strip()
    description = str(job.get("description") or "").strip()

    if not settings.gemini_api_key:
        logger.info(
            "job.interview_prep.skipped",
            extra={"service": "backend", "reason": "gemini_api_key_missing", "job_id": str(job.get("id"))},
        )
        return None

    if not title and not description:
        logger.info(
            "job.interview_prep.skipped",
            extra={"service": "backend", "reason": "job_context_missing", "job_id": str(job.get("id"))},
        )
        return None

    try:
        return call_gemini_interview_prep(title, description)
    except (URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError) as error:
        logger.warning(
            "job.interview_prep.failed",
            extra={"service": "backend", "job_id": str(job.get("id")), "error": str(error)},
        )
        return None


def call_gemini_interview_prep(title: str, description: str) -> dict[str, Any]:
    prompt = (
        "Create a concise mock interview prep guide for this job. "
        "Return only valid JSON with exactly these keys: "
        "core_topics as an array of strings, "
        f"technical_questions as an array of exactly {TECHNICAL_QUESTION_LIMIT} strings, "
        f"behavioral_questions as an array of exactly {BEHAVIORAL_QUESTION_LIMIT} strings. "
        f"Hard cap: return no more than {TOTAL_QUESTION_LIMIT} total questions across both question arrays.\n\n"
        f"Job Title:\n{title[:500]}\n\n"
        f"Description Preview:\n{description[:12000]}"
    )
    text = call_gemini_text(
        prompt,
        "Return only valid JSON. Do not wrap the response in markdown. No extra prose.",
        generation_config={"thinking_level": "low", "temperature": 0.2},
        timeout_seconds=90,
    )
    parsed = json.loads(clean_json_text(text))

    technical_questions = normalize_string_list(parsed.get("technical_questions"))[:TECHNICAL_QUESTION_LIMIT]
    remaining_slots = max(TOTAL_QUESTION_LIMIT - len(technical_questions), 0)
    behavioral_questions = normalize_string_list(parsed.get("behavioral_questions"))[: min(BEHAVIORAL_QUESTION_LIMIT, remaining_slots)]

    return {
        "core_topics": normalize_string_list(parsed.get("core_topics"))[:8],
        "technical_questions": technical_questions,
        "behavioral_questions": behavioral_questions,
    }


def clean_json_text(text: str) -> str:
    cleaned = str(text or "").strip()

    if cleaned.startswith("```json"):
        cleaned = cleaned.removeprefix("```json").strip()
    elif cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```").strip()

    if cleaned.endswith("```"):
        cleaned = cleaned.removesuffix("```").strip()

    return cleaned


def normalize_string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []

    return [str(item).strip() for item in value if str(item).strip()]
