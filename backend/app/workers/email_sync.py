import asyncio
import imaplib
import json
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from email.utils import parseaddr
from typing import Any
from urllib.error import URLError

from psycopg import OperationalError

from app.core.db import db_connection
from app.core.job_events import publish_job_event
from app.core.logging import get_logger
from app.core.settings import get_settings
from app.services.gemini import call_gemini_text
from app.services.interview_prep import ensure_interview_prep_for_job
from app.services.job_status import update_job_status

logger = get_logger(__name__)
SYNC_KEY = "inbox_status_sync"
ACTIONABLE_STATUSES = {"applied", "interviewing", "offer", "rejected"}
TRANSIENT_DB_RETRY_SECONDS = 60


@dataclass
class EmailDocument:
    sender_email: str
    subject: str
    body_preview: str
    received_at: datetime
    message_id: str


class EmailStatusSyncWorker:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._stop_event = asyncio.Event()

    async def run_forever(self) -> None:
        if not self._is_configured():
            logger.info("email_sync.disabled", extra={"service": "backend", "reason": "missing_or_disabled_config"})
            return

        logger.info(
            "email_sync.started",
            extra={
                "service": "backend",
                "interval_seconds": self.settings.email_sync_interval_seconds,
                "mailbox": self.settings.email_sync_mailbox,
            },
        )

        while not self._stop_event.is_set():
            sleep_seconds = self.settings.email_sync_interval_seconds

            try:
                await asyncio.to_thread(self.sync_once)
            except OperationalError as error:
                sleep_seconds = min(TRANSIENT_DB_RETRY_SECONDS, self.settings.email_sync_interval_seconds)
                logger.warning(
                    "email_sync.database_unavailable",
                    extra={
                        "service": "backend",
                        "error": str(error),
                        "retry_seconds": sleep_seconds,
                    },
                )
            except Exception as error:
                logger.exception("email_sync.failed", extra={"service": "backend", "error": str(error)})

            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=sleep_seconds)
            except asyncio.TimeoutError:
                continue

    def stop(self) -> None:
        self._stop_event.set()

    def _is_configured(self) -> bool:
        return all(
            [
                self.settings.email_sync_enabled,
                self.settings.email_sync_imap_host,
                self.settings.email_sync_imap_username,
                self.settings.email_sync_imap_password,
            ]
        )

    def sync_once(self) -> None:
        cursor = get_last_synced_at()

        if cursor is None:
            set_last_synced_at(datetime.now(timezone.utc))
            logger.info("email_sync.cursor_initialized", extra={"service": "backend", "key": SYNC_KEY})
            return

        rules = load_active_tracking_rules()

        if not rules:
            set_last_synced_at(datetime.now(timezone.utc))
            logger.info("email_sync.no_rules", extra={"service": "backend"})
            return

        emails = fetch_emails_after(self.settings, cursor)
        max_received_at = cursor
        processed_events: list[dict[str, Any]] = []

        for email_document in emails:
            if email_document.received_at > max_received_at:
                max_received_at = email_document.received_at

            matched_jobs = [job for job in rules if sender_matches_rule(email_document.sender_email, job["tracked_email_rule"])]
            target_jobs = filter_jobs_by_email_context(matched_jobs, email_document)

            if matched_jobs and not target_jobs:
                processed_events.append(
                    {
                        "sender_email": email_document.sender_email,
                        "message_id": email_document.message_id,
                        "classification": "skipped_ambiguous_job_context",
                        "matched_job_ids": [str(job["id"]) for job in matched_jobs],
                    }
                )
                continue

            for job in target_jobs:
                status = classify_email_status(email_document)

                processed_events.append(
                    {
                        "job_id": str(job["id"]),
                        "sender_email": email_document.sender_email,
                        "message_id": email_document.message_id,
                        "classification": status,
                    }
                )

                if status not in ACTIONABLE_STATUSES:
                    continue

                with db_connection() as connection:
                    updated_job = update_job_status(
                        connection,
                        str(job["id"]),
                        status,
                        f"Status auto-updated via inbox sync rule from {email_document.sender_email}.",
                        "email_sync",
                    )

                if updated_job:
                    if str(updated_job["status"]).lower() == "interviewing" and not updated_job.get("interview_prep_json"):
                        prepared_job = ensure_interview_prep_for_job(str(updated_job["id"]), "email_sync")

                        if prepared_job:
                            updated_job = prepared_job

                    publish_job_event(
                        "job.status_changed",
                        {
                            "job_id": str(updated_job["id"]),
                            "status": updated_job["status"],
                            "event_source": "email_sync",
                        },
                    )

        set_last_synced_at(max_received_at)
        logger.info(
            "email_sync.completed",
            extra={
                "service": "backend",
                "emails_seen": len(emails),
                "email_sync_events": processed_events,
                "last_synced_at": max_received_at.isoformat(),
            },
        )


def get_last_synced_at() -> datetime | None:
    with db_connection() as connection:
        row = connection.execute(
            "SELECT last_synced_at FROM email_sync_state WHERE key = %s",
            (SYNC_KEY,),
        ).fetchone()

    return row["last_synced_at"] if row else None


def set_last_synced_at(value: datetime) -> None:
    with db_connection() as connection:
        connection.execute(
            """
            INSERT INTO email_sync_state (key, last_synced_at, updated_at)
            VALUES (%s, %s, NOW())
            ON CONFLICT (key) DO UPDATE
            SET last_synced_at = EXCLUDED.last_synced_at,
                updated_at = NOW()
            """,
            (SYNC_KEY, value),
        )


def load_active_tracking_rules() -> list[dict[str, Any]]:
    with db_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, title, company_name, tracked_email_rule, status
            FROM jobs
            WHERE tracked_email_rule IS NOT NULL
              AND BTRIM(tracked_email_rule) <> ''
              AND LOWER(status) NOT IN ('closed', 'rejected', 'archived')
            """,
        ).fetchall()

    return [dict(row) for row in rows]


def fetch_emails_after(settings: Any, cursor: datetime) -> list[EmailDocument]:
    since = (cursor - timedelta(days=1)).strftime("%d-%b-%Y")
    documents: list[EmailDocument] = []

    with imaplib.IMAP4_SSL(settings.email_sync_imap_host, settings.email_sync_imap_port) as client:
        client.login(settings.email_sync_imap_username, settings.email_sync_imap_password)
        client.select(settings.email_sync_mailbox)
        status, data = client.search(None, "SINCE", since)

        if status != "OK":
            raise RuntimeError(f"IMAP search failed with status {status}")

        for message_id_bytes in data[0].split():
            status, fetched = client.fetch(message_id_bytes, "(INTERNALDATE BODY.PEEK[])")

            if status != "OK" or not fetched:
                continue

            received_at = parse_internal_date(fetched[0][0])

            if received_at <= cursor:
                continue

            raw_message = fetched[0][1]
            message = BytesParser(policy=policy.default).parsebytes(raw_message)
            sender_email = parseaddr(str(message.get("From", "")))[1].lower()
            subject = str(message.get("Subject", "")).strip()
            body_preview = first_two_paragraphs(extract_text_body(message))

            if sender_email:
                documents.append(
                    EmailDocument(
                        sender_email=sender_email,
                        subject=subject,
                        body_preview=body_preview,
                        received_at=received_at,
                        message_id=str(message.get("Message-ID", message_id_bytes.decode("utf-8", errors="ignore"))),
                    )
                )

    return documents


def parse_internal_date(fetch_metadata: bytes) -> datetime:
    parsed = imaplib.Internaldate2tuple(fetch_metadata)

    if parsed is None:
        return datetime.now(timezone.utc)

    return datetime.fromtimestamp(time.mktime(parsed), tz=timezone.utc)


def extract_text_body(message: Any) -> str:
    if message.is_multipart():
        html_body = ""

        for part in message.walk():
            if part.get_content_type() == "text/plain" and not part.get_filename():
                return str(part.get_content())

            if part.get_content_type() == "text/html" and not part.get_filename():
                html_body = str(part.get_content())

        return html_to_text(html_body)

    if message.get_content_type() == "text/plain":
        return str(message.get_content())

    if message.get_content_type() == "text/html":
        return html_to_text(str(message.get_content()))

    return ""


def html_to_text(value: str) -> str:
    text = re.sub(r"(?i)<\s*br\s*/?\s*>", "\n", value or "")
    text = re.sub(r"(?i)</\s*p\s*>", "\n\n", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"[ \t]+", " ", text).strip()


def first_two_paragraphs(value: str) -> str:
    paragraphs = [paragraph.strip() for paragraph in re.split(r"\n\s*\n", value or "") if paragraph.strip()]
    return "\n\n".join(paragraphs[:2])


def sender_matches_rule(sender_email: str, tracked_email_rule: str) -> bool:
    sender = str(sender_email or "").strip().lower()
    rule = str(tracked_email_rule or "").strip().lower()

    if not sender or not rule:
        return False

    if rule.startswith("@"):
        return sender.endswith(rule)

    return sender == rule


def filter_jobs_by_email_context(matched_jobs: list[dict[str, Any]], email_document: EmailDocument) -> list[dict[str, Any]]:
    if len(matched_jobs) <= 1:
        return matched_jobs

    context_matched_jobs = [job for job in matched_jobs if job_context_matches_email(job, email_document)]

    if not context_matched_jobs:
        logger.info(
            "email_sync.ambiguous_match_skipped",
            extra={
                "service": "backend",
                "sender_email": email_document.sender_email,
                "message_id": email_document.message_id,
                "matched_job_ids": [str(job["id"]) for job in matched_jobs],
            },
        )

    return context_matched_jobs


def job_context_matches_email(job: dict[str, Any], email_document: EmailDocument) -> bool:
    email_text = normalize_match_text(f"{email_document.subject} {email_document.body_preview}")
    title = normalize_match_text(str(job.get("title") or ""))
    company_name = normalize_match_text(str(job.get("company_name") or ""))

    if title and title in email_text:
        return True

    if company_name and title_token_overlap(title, email_text) >= 2 and company_name in email_text:
        return True

    return title_token_overlap(title, email_text) >= 3


def normalize_match_text(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", value.lower())).strip()


def title_token_overlap(title: str, email_text: str) -> int:
    ignored_tokens = {"and", "for", "the", "with", "engineer", "developer", "specialist", "associate", "senior", "junior"}
    title_tokens = {token for token in title.split() if len(token) >= 3 and token not in ignored_tokens}
    email_tokens = set(email_text.split())
    return len(title_tokens & email_tokens)


def classify_email_status(email_document: EmailDocument) -> str:
    settings = get_settings()
    deterministic_status = classify_email_status_by_rules(email_document)

    if deterministic_status != "neutral":
        logger.info(
            "email_sync.classification.rule_matched",
            extra={
                "service": "backend",
                "classification": deterministic_status,
                "subject": email_document.subject,
            },
        )
        return deterministic_status

    if not settings.gemini_api_key:
        logger.info("email_sync.classification.skipped", extra={"service": "backend", "reason": "gemini_api_key_missing"})
        return "neutral"

    prompt = (
        "Allowed output values: applied, interviewing, offer, rejected, neutral.\n\n"
        "Classification rules:\n"
        "- applied: application acknowledgements or confirmation that an application was received.\n"
        "- interviewing: interview invitations, interview scheduling, assessments, exams, coding tests, next-step screens.\n"
        "- offer: congratulations, offer letters, compensation/package discussion after selection.\n"
        "- rejected: rejection notices, not selected, moving forward with other candidates.\n"
        "- neutral: unrelated chatter, newsletters, job alerts, account notifications, generic marketing.\n\n"
        f"Subject:\n{email_document.subject[:500]}\n\n"
        f"Body preview:\n{email_document.body_preview[:4000]}"
    )

    try:
        text = call_gemini_text(
            prompt,
            (
                "You are a strict recruiting email classifier for a Kanban job tracker. "
                "Return exactly one lowercase string from this enum and no other text: "
                "applied, interviewing, offer, rejected, neutral."
            ),
        )
    except (URLError, TimeoutError, json.JSONDecodeError, KeyError, ValueError) as error:
        logger.warning("email_sync.classification.failed", extra={"service": "backend", "error": str(error)})
        return "neutral"

    status = re.sub(r"[^a-z]", "", text.strip().lower())

    return status if status in ACTIONABLE_STATUSES | {"neutral"} else "neutral"


def classify_email_status_by_rules(email_document: EmailDocument) -> str:
    text = f"{email_document.subject}\n{email_document.body_preview}".lower()

    if re.search(r"\b(unfortunately|not selected|not move forward|moving forward with other candidates|decided to pursue other candidates|unable to offer|reject(ed|ion)|will not be proceeding|will not proceed|not successful|no longer under consideration)\b", text):
        return "rejected"

    if re.search(r"\b(interview invitation|invite you to (an? )?(preliminary )?interview|would love to invite you|interview details|schedule (an? )?interview|next[-\s]?step screen|coding test|technical assessment|assessment)\b", text):
        return "interviewing"

    if re.search(r"\b(offer letter|job offer|pleased to offer|we are delighted to offer|congratulations[,! ]+we (would like|are pleased)|compensation package)\b", text):
        return "offer"

    if re.search(r"\b(application (has been )?(received|submitted)|thank you for your application|we received your application|application confirmation)\b", text):
        return "applied"

    return "neutral"
