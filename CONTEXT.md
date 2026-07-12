# CONTEXT.md

Project context for TalentPipeline.

## Product Goal

TalentPipeline is a local-first job application tracking system. It captures job postings from the browser, stores normalized job records in PostgreSQL, and displays them in a frontend dashboard for tracking status through the application pipeline.

## Current Architecture

```text
Chrome extension
  -> POST http://localhost:8000/api/v1/jobs
  -> FastAPI backend
  -> PostgreSQL

Next.js frontend dashboard
  -> GET/PATCH http://localhost:8000/api/v1/jobs
  -> FastAPI backend
  -> PostgreSQL
```

## Runtime

- Local orchestration uses Docker Compose.
- Backend is exposed on `http://localhost:8000`.
- Frontend is exposed on `http://localhost:3000`.
- PostgreSQL is exposed on `localhost:5432`.
- Root setup scripts:
  - `setup.ps1` for PowerShell.
  - `setup.cmd` for Command Prompt.
  - `setup.sh` for shell environments.

## Backend

- Location: `backend/`
- Framework: FastAPI.
- Python dependencies are managed with `uv`.
- Entrypoint: `backend/app/main.py`.
- Database connection helper: `backend/app/core/db.py`.
- Job API: `backend/app/api/jobs.py`.
- Health API: `backend/app/api/health.py`.
- Structured JSON logging: `backend/app/core/logging.py`.

Current job endpoints:

- `POST /api/v1/jobs`: create and persist a job.
- `GET /api/v1/jobs`: list recent jobs.
- `GET /api/v1/jobs/events`: server-sent event stream for dashboard auto-refresh.
- `PATCH /api/v1/jobs/{job_id}`: update job status and/or `tracked_email_rule`.

`POST /api/v1/jobs` is idempotent on `source_url`. Repeated captures update the existing row instead of creating duplicates.

The backend accepts both snake_case and camelCase extension payload fields:

- `company_name` or `companyName`
- `source_url` or `originalUrl`
- `description` or `descriptionRaw`
- `source_platform` or `sourcePlatform`
- `work_arrangement` or `workArrangement`

Persisted jobs also include optional AI enrichment fields:

- `primary_tech_stack`
- `experience_required_years`
- `salary_metadata`
- `tracked_email_rule`

If `GEMINI_API_KEY` is blank, enrichment is skipped and logged without failing ingestion. Gemini calls use Google REST Interactions API (`/v1beta/interactions`) through `backend/app/services/gemini.py`; default model is `gemini-3.5-flash`.

Email status sync is disabled by default. When `EMAIL_SYNC_ENABLED=true` and IMAP settings are present, the backend starts an hourly worker that:

- Tracks a persistent inbox cursor in `email_sync_state`.
- Fetches only emails newer than the last cursor.
- Matches sender email addresses against active jobs with `tracked_email_rule`.
- If one email matches multiple active jobs, requires job-title/company context before updating to avoid moving the wrong same-company application.
- Sends subject plus first two body paragraphs to Gemini for one-word classification: `applied`, `interviewing`, `offer`, `rejected`, or `neutral`.
- Updates actionable job statuses and appends `application_history` notes.

Source URL normalization happens before persistence:

```text
https://www.linkedin.com/jobs/search/?currentJobId=4431553077&origin=...
```

becomes:

```text
https://www.linkedin.com/jobs/view/4431553077
```

Indeed URLs with `jk`, `vjk`, or `currentJobId` become:

```text
https://ph.indeed.com/viewjob?jk=<job-key>
```

JobStreet and SEEK URLs with `/job/<id>` or `jobId` query params become:

```text
https://ph.jobstreet.com/job/<job-id>
```

## Database

- PostgreSQL service is defined in `docker-compose.yml`.
- First-run initialization is in `docker/db-init/01-init-db.sh`.
- Tables:
  - `users`
  - `jobs`
  - `application_history`
- The init script seeds an admin user from `.env` using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- `pgcrypto` is enabled for UUID generation and password hashing.

Important: `docker/db-init/01-init-db.sh` runs inside the Linux PostgreSQL container. It is not a Windows host script.

## Frontend

- Location: `frontend/`
- Next.js App Router with TypeScript, Tailwind CSS, shadcn-style Radix primitives, and Lucide React.
- Static export is served by Nginx in Docker.
- Main route: `frontend/src/app/page.tsx`.
- Dashboard client component: `frontend/src/components/dashboard/dashboard-client.tsx`.
- API utilities: `frontend/src/lib/api.ts`.
- Logger: `frontend/src/lib/logger.ts`.
- Status mapping: `frontend/src/lib/status-config.ts`.

Current behavior:

- Checks backend health.
- Loads saved jobs from `GET /api/v1/jobs`.
- Displays saved job metrics.
- Shows a Kanban board with `Saved`, `Applied`, `Interviewing`, `Offer`, and `Closed` lanes.
- Allows status updates through `PATCH /api/v1/jobs/{job_id}` and moves cards without a full reload.
- Allows saving an Email Status Sync rule from the description modal.
- Subscribes to backend server-sent events so extension saves and email sync status changes refresh the board automatically.
- Uses `NEXT_PUBLIC_TALENTPIPELINE_API_URL` with `http://localhost:8000` fallback.

## Browser Extension

There is one extension folder:

- `extension/`
  - Current working extension with LinkedIn, JobStreet, Indeed, and Bossjob parsing.
  - Uses `background.js` as a Manifest V3 service worker.
  - Sends saved jobs to `http://localhost:8000/api/v1/jobs`.
  - Reload it at `chrome://extensions` after source changes.

## Logging Policy

All tiers should emit structured logs with:

- `timestamp`
- `level`
- `service`
- `message`
- optional `details`, `request_id`, `user_id`, and relevant domain fields

Backend logs go to stdout as JSON. Frontend and extension logs wrap console output with JSON payloads. Container logs should remain aggregator-friendly.

## Near-Term Objectives

- Make extension-to-backend saves reliable and observable.
- Improve frontend tracking UX with filtering and status lanes.
- Add duplicate detection for repeated captures from the same source URL.
- Add migrations or repeatable schema management before the database grows further.
- Add backend tests for payload normalization and URL normalization.
