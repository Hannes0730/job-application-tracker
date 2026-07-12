import asyncio
import json
import re
from uuid import uuid4
from typing import Any
from urllib.error import URLError
from urllib.parse import parse_qs, urlparse

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from app.core.db import db_connection
from app.core.job_events import publish_job_event, subscribe_job_events
from app.core.logging import get_logger
from app.core.settings import get_settings
from app.services.gemini import call_gemini_text
from app.services.interview_prep import ensure_interview_prep_for_job
from app.services.job_status import update_job_status

router = APIRouter(tags=["jobs"])
logger = get_logger(__name__)


class JobCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    title: str = Field(default="")
    company_name: str = Field(default="", validation_alias=AliasChoices("company_name", "companyName"))
    location: str = Field(default="")
    source_url: str = Field(default="", validation_alias=AliasChoices("source_url", "originalUrl"))
    description: str = Field(default="", validation_alias=AliasChoices("description", "descriptionRaw"))
    source_platform: str = Field(default="", validation_alias=AliasChoices("source_platform", "sourcePlatform"))
    work_arrangement: str = Field(default="", validation_alias=AliasChoices("work_arrangement", "workArrangement"))


class JobUpdate(BaseModel):
    status: str | None = None
    tracked_email_rule: str | None = None


@router.post("/jobs", status_code=201)
async def create_job(payload: JobCreate) -> dict[str, Any]:
    source_url = normalize_source_url(payload.source_url)
    work_arrangement, work_arrangement_note = infer_work_arrangement(
        payload.work_arrangement,
        payload.description,
        payload.location,
    )
    enrichment = await enrich_description(payload.description)

    with db_connection() as connection:
        row = connection.execute(
            """
            INSERT INTO jobs (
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
                status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NULL, 'saved')
            ON CONFLICT (source_url) DO UPDATE
            SET description = EXCLUDED.description,
                title = EXCLUDED.title,
                company_name = EXCLUDED.company_name,
                location = EXCLUDED.location,
                source_platform = EXCLUDED.source_platform,
                work_arrangement = EXCLUDED.work_arrangement,
                work_arrangement_note = EXCLUDED.work_arrangement_note,
                primary_tech_stack = EXCLUDED.primary_tech_stack,
                experience_required_years = EXCLUDED.experience_required_years,
                salary_metadata = EXCLUDED.salary_metadata,
                updated_at = NOW()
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
                status,
                created_at,
                updated_at
            """,
            (
                payload.title or "Untitled job",
                payload.company_name,
                payload.location,
                payload.source_platform,
                source_url,
                payload.description,
                work_arrangement,
                work_arrangement_note,
                enrichment["primary_tech_stack"],
                enrichment["experience_required_years"],
                enrichment["salary_metadata"],
            ),
        ).fetchone()

    logger.info(
        "job.create.persisted",
        extra={
            "service": "backend",
            "job_id": str(row["id"]),
            "job_title": row["title"],
            "company_name": row["company_name"],
            "source_url": row["source_url"],
        },
    )
    publish_job_event("job.saved", {"job_id": str(row["id"]), "source_url": row["source_url"]})
    return {"ok": True, "job": serialize_job(row)}


def normalize_source_url(source_url: str) -> str:
    if is_invalid_source_url(source_url):
        return f"urn:talentpipeline:missing-source-url:{uuid4()}"

    parsed_url = urlparse(source_url or "")
    hostname = parsed_url.netloc.lower()
    query = parse_qs(parsed_url.query)

    if hostname.endswith("linkedin.com"):
        current_job_id = query.get("currentJobId", [""])[0].strip()

        if current_job_id.isdigit():
            return f"https://www.linkedin.com/jobs/view/{current_job_id}"

    if re.search(r"(^|\.)indeed\.[a-z.]+$", hostname):
        job_key = first_query_value(query, ["jk", "vjk", "currentJobId"])

        if job_key:
            return f"{parsed_url.scheme}://{parsed_url.netloc}/viewjob?jk={job_key}"

    if re.search(r"(^|\.)(jobstreet|seek)\.[a-z.]+$", hostname):
        path_match = re.search(r"/job/(\d+)", parsed_url.path, flags=re.IGNORECASE)
        job_id = path_match.group(1) if path_match else first_query_value(query, ["jobId", "jobid", "job_id", "currentJobId"])

        if job_id and job_id.isdigit():
            return f"{parsed_url.scheme}://{parsed_url.netloc}/job/{job_id}"

    return source_url


def is_invalid_source_url(source_url: str) -> bool:
    cleaned = str(source_url or "").strip().lower()

    if not cleaned or cleaned in {"undefined", "null"}:
        return True

    parsed_url = urlparse(cleaned)

    if parsed_url.path.rstrip("/").endswith("/undefined") or parsed_url.path.rstrip("/").endswith("/null"):
        return True

    return False


def first_query_value(query: dict[str, list[str]], names: list[str]) -> str:
    for name in names:
        value = query.get(name, [""])[0].strip()

        if value:
            return value

    return ""


def infer_work_arrangement(raw_value: str, description: str, location: str) -> tuple[str, str]:
    normalized = normalize_work_arrangement(raw_value)

    if normalized != "Unknown":
        return normalized, ""

    haystack = " ".join([description or "", location or ""])
    patterns = [
        (
            "Hybrid",
            r"\b(hybrid\s+(setup|work|working|arrangement|schedule|role)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*hybrid|partly remote|partially remote|remote and onsite|remote and on[-\s]?site)\b",
            "Backend inferred Hybrid from job text. Please double check.",
        ),
        (
            "Remote",
            r"\b(wfh|work from home|remote\s+(setup|work|working|role|position|job)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*remote|home[-\s]?based|telecommute|distributed team)\b",
            "Backend inferred Remote from job text. Please double check.",
        ),
        (
            "Onsite",
            r"\b(on[-\s]?site\s+(setup|work|working|role|position|job)|work\s+(setup|arrangement|schedule)\s*[:\-]?\s*on[-\s]?site|onsite|in office|in-office|office[-\s]?based|work at office|work onsite|in person|in-person|work location:\s*in person|willing to work in [a-z .,-]+)\b",
            "Backend inferred Onsite from job text. Please double check.",
        ),
    ]

    for value, pattern, note in patterns:
        if re.search(pattern, haystack, flags=re.IGNORECASE):
            return value, note

    return "Unknown", ""


def normalize_work_arrangement(value: str) -> str:
    cleaned = str(value or "").strip().lower()

    if cleaned in {"remote", "hybrid", "onsite", "unknown"}:
        return cleaned.capitalize()

    if cleaned in {"on-site", "on site", "in person", "in-office", "in office"}:
        return "Onsite"

    return "Unknown"


async def enrich_description(description: str) -> dict[str, Any]:
    settings = get_settings()
    fallback = {
        "primary_tech_stack": [],
        "experience_required_years": None,
        "salary_metadata": None,
    }

    if not settings.gemini_api_key:
        logger.info(
            "job.enrichment.skipped",
            extra={"service": "backend", "reason": "gemini_api_key_missing"},
        )
        return fallback

    if not description.strip():
        logger.info(
            "job.enrichment.skipped",
            extra={"service": "backend", "reason": "description_missing"},
        )
        return fallback

    try:
        return await asyncio.to_thread(call_gemini_enrichment, description, fallback)
    except (URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError) as error:
        logger.warning(
            "job.enrichment.failed",
            extra={"service": "backend", "error": str(error)},
        )
        return fallback


def call_gemini_enrichment(description: str, fallback: dict[str, Any]) -> dict[str, Any]:
    prompt = (
        "Extract job metadata from this Philippine job description. "
        "Return only valid JSON with keys: primary_tech_stack as array of strings, "
        "experience_required_years as integer or null, salary_metadata as string or null. "
        "Pay close attention to PHP, Peso, monthly, annual, and range salary notations.\n\n"
        f"Description:\n{description[:12000]}"
    )
    text = call_gemini_text(
        prompt,
        "Return only valid JSON. Do not wrap the response in markdown.",
    )
    parsed = json.loads(text.removeprefix("```json").removeprefix("```").removesuffix("```").strip())

    return fallback | {
        "primary_tech_stack": normalize_string_list(parsed.get("primary_tech_stack")),
        "experience_required_years": normalize_int_or_none(parsed.get("experience_required_years")),
        "salary_metadata": normalize_string_or_none(parsed.get("salary_metadata")),
    }


def normalize_string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []

    return [str(item).strip() for item in value if str(item).strip()]


def normalize_int_or_none(value: Any) -> int | None:
    if value in (None, ""):
        return None

    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def normalize_string_or_none(value: Any) -> str | None:
    cleaned = str(value or "").strip()
    return cleaned or None


@router.get("/jobs")
async def list_jobs() -> dict[str, Any]:
    with db_connection() as connection:
        rows = connection.execute(
            """
            SELECT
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
                status,
                created_at,
                updated_at
            FROM jobs
            ORDER BY created_at DESC
            LIMIT 100
            """
        ).fetchall()

    return {"jobs": [serialize_job(row) for row in rows]}


@router.get("/jobs/events")
async def stream_job_events() -> StreamingResponse:
    return StreamingResponse(
        subscribe_job_events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )


@router.patch("/jobs/{job_id}")
async def update_job(job_id: str, payload: JobUpdate) -> dict[str, Any]:
    if payload.status is None and payload.tracked_email_rule is None:
        raise HTTPException(status_code=400, detail="No job updates provided")

    with db_connection() as connection:
        if payload.tracked_email_rule is not None:
            connection.execute(
                """
                UPDATE jobs
                SET tracked_email_rule = NULLIF(BTRIM(%s), ''), updated_at = NOW()
                WHERE id = %s
                """,
                (payload.tracked_email_rule, job_id),
            )

        if payload.status is not None:
            try:
                row = update_job_status(
                    connection,
                    job_id,
                    payload.status,
                    "Status manually updated from dashboard.",
                    "manual",
                )
            except ValueError as error:
                raise HTTPException(status_code=400, detail=str(error)) from error
        else:
            row = connection.execute(
                """
                SELECT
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
                status,
                created_at,
                updated_at
                FROM jobs
                WHERE id = %s
                """,
                (job_id,),
            ).fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Job not found")

    row = dict(row)
    if should_generate_interview_prep(row):
        updated_row = await asyncio.to_thread(ensure_interview_prep_for_job, str(row["id"]), "manual")

        if updated_row is not None:
            row = updated_row

    publish_job_event("job.updated", {"job_id": str(row["id"]), "status": row["status"]})
    return {"ok": True, "job": serialize_job(row)}


def should_generate_interview_prep(row: dict[str, Any]) -> bool:
    if str(row.get("status") or "").strip().lower() != "interviewing":
        return False

    existing = row.get("interview_prep_json")
    return existing in (None, {}, [])


@router.delete("/jobs/{job_id}")
async def delete_job(job_id: str) -> dict[str, Any]:
    with db_connection() as connection:
        row = connection.execute(
            """
            DELETE FROM jobs
            WHERE id = %s
            RETURNING id, title
            """,
            (job_id,),
        ).fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Job not found")

    logger.info(
        "job.delete.completed",
        extra={"service": "backend", "job_id": str(row["id"]), "job_title": row["title"]},
    )
    publish_job_event("job.deleted", {"job_id": str(row["id"])})
    return {"ok": True, "deleted_job_id": str(row["id"])}


@router.delete("/jobs")
async def delete_all_jobs() -> dict[str, Any]:
    with db_connection() as connection:
        row = connection.execute("DELETE FROM jobs").rowcount

    deleted_count = int(row or 0)
    logger.warning(
        "job.delete_all.completed",
        extra={"service": "backend", "deleted_count": deleted_count},
    )
    publish_job_event("jobs.deleted_all", {"deleted_count": deleted_count})
    return {"ok": True, "deleted_count": deleted_count}


def serialize_job(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(row["id"]),
        "title": row["title"],
        "company_name": row["company_name"],
        "location": row["location"],
        "source_platform": row["source_platform"],
        "source_url": row["source_url"],
        "description": row["description"],
        "work_arrangement": row["work_arrangement"],
        "work_arrangement_note": row["work_arrangement_note"],
        "primary_tech_stack": list(row["primary_tech_stack"] or []),
        "experience_required_years": row["experience_required_years"],
        "salary_metadata": row["salary_metadata"],
        "tracked_email_rule": row["tracked_email_rule"],
        "interview_prep_json": row["interview_prep_json"],
        "status": row["status"],
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }
