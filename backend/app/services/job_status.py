from typing import Any

from psycopg import Connection

from app.core.logging import get_logger

logger = get_logger(__name__)

VALID_STATUSES = {"saved", "applied", "interviewing", "offer", "closed", "rejected", "archived", "offer_declined"}


def update_job_status(
    connection: Connection,
    job_id: str,
    status: str,
    notes: str,
    event_source: str,
) -> dict[str, Any] | None:
    normalized_status = str(status or "").strip().lower()

    if normalized_status not in VALID_STATUSES:
        raise ValueError(f"Unsupported job status: {status}")

    row = connection.execute(
        """
        UPDATE jobs
        SET status = %s, updated_at = NOW()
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
        (normalized_status, job_id),
    ).fetchone()

    if row is None:
        return None

    connection.execute(
        """
        INSERT INTO application_history (job_id, status, notes)
        VALUES (%s, %s, %s)
        """,
        (job_id, normalized_status, notes),
    )

    logger.info(
        "job.status.updated",
        extra={
            "service": "backend",
            "event_source": event_source,
            "status_update_events": [
                {
                    "job_id": str(row["id"]),
                    "job_title": row["title"],
                    "status": normalized_status,
                    "notes": notes,
                }
            ],
        },
    )
    return dict(row)
