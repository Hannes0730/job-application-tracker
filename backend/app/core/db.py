from collections.abc import Iterator
from contextlib import contextmanager

import psycopg
from psycopg.rows import dict_row

from app.core.settings import get_settings


@contextmanager
def db_connection() -> Iterator[psycopg.Connection]:
    settings = get_settings()

    with psycopg.connect(
        host=settings.postgres_host,
        port=settings.postgres_port,
        dbname=settings.postgres_db,
        user=settings.postgres_user,
        password=settings.postgres_password,
        row_factory=dict_row,
    ) as connection:
        yield connection


def ensure_database_schema() -> None:
    with db_connection() as connection:
        connection.execute(
            """
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source_platform TEXT NOT NULL DEFAULT '';
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_arrangement TEXT NOT NULL DEFAULT 'Unknown';
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS work_arrangement_note TEXT NOT NULL DEFAULT '';
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS primary_tech_stack TEXT[] NOT NULL DEFAULT '{}';
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_required_years INTEGER;
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_metadata TEXT;
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS tracked_email_rule TEXT;
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS interview_prep_json JSONB;
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS resume_tweaks_json JSONB;
            ALTER TABLE jobs ADD COLUMN IF NOT EXISTS harvard_resume_json JSONB;

            CREATE TABLE IF NOT EXISTS email_sync_state (
                key TEXT PRIMARY KEY,
                last_synced_at TIMESTAMPTZ,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_jobs_tracked_email_rule ON jobs(tracked_email_rule);

            UPDATE jobs
            SET source_url = 'https://www.linkedin.com/jobs/view/' || substring(source_url from 'currentJobId=([0-9]+)'),
                updated_at = NOW()
            WHERE source_url LIKE 'https://www.linkedin.com/jobs/search/?%'
              AND substring(source_url from 'currentJobId=([0-9]+)') IS NOT NULL;

            UPDATE jobs
            SET source_url = substring(source_url from '^(https?://[^/]+)') || '/viewjob?jk=' || (regexp_match(source_url, '[?&](jk|vjk|currentJobId)=([^&#]+)'))[2],
                updated_at = NOW()
            WHERE source_url ~* '^https?://([^/]+\\.)?indeed\\.[^/]+/'
              AND regexp_match(source_url, '[?&](jk|vjk|currentJobId)=([^&#]+)') IS NOT NULL;

            UPDATE jobs
            SET source_url = substring(source_url from '^(https?://[^/]+)') || '/job/' || (regexp_match(source_url, '[?&](jobId|jobid|job_id|currentJobId)=([0-9]+)'))[2],
                updated_at = NOW()
            WHERE source_url ~* '^https?://([^/]+\\.)?(jobstreet|seek)\\.[^/]+/'
              AND substring(source_url from '/job/[0-9]+') IS NULL
              AND regexp_match(source_url, '[?&](jobId|jobid|job_id|currentJobId)=([0-9]+)') IS NOT NULL;

            UPDATE jobs
            SET source_url = substring(source_url from '^(https?://[^/]+)') || substring(source_url from '(/job/[0-9]+)'),
                updated_at = NOW()
            WHERE source_url ~* '^https?://([^/]+\\.)?(jobstreet|seek)\\.[^/]+/'
              AND substring(source_url from '(/job/[0-9]+)') IS NOT NULL
              AND source_url !~* '^https?://[^/]+/job/[0-9]+$';

            WITH ranked_jobs AS (
                SELECT
                    ctid,
                    ROW_NUMBER() OVER (
                        PARTITION BY source_url
                        ORDER BY updated_at DESC, created_at DESC, id DESC
                    ) AS duplicate_rank
                FROM jobs
            )
            DELETE FROM jobs
            WHERE ctid IN (
                SELECT ctid
                FROM ranked_jobs
                WHERE duplicate_rank > 1
            );

            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_constraint
                    WHERE conname = 'unique_source_url'
                ) THEN
                    ALTER TABLE jobs ADD CONSTRAINT unique_source_url UNIQUE (source_url);
                END IF;
            END $$;
            """
        )
