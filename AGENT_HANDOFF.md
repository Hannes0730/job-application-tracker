# AGENT_HANDOFF.md

Live handoff state for next agent. Overwrite this file at end of each meaningful task.

## Current State

TalentPipeline runs locally through Docker Compose:

- Backend: `http://localhost:8000`
- Frontend: `http://localhost:3000`
- PostgreSQL host port last observed: `localhost:5433` -> container `5432`

Current flow:

```text
extension capture -> POST /api/v1/jobs -> FastAPI -> PostgreSQL -> Next.js Kanban dashboard
email sync rule -> hourly IMAP poll -> Gemini status classification -> job status/history update -> SSE dashboard refresh
manual or email-sync status interviewing -> Gemini interview prep JSON -> dashboard download .txt prep guide
```

## Last Completed Task

Changed interview prep generation to a 10-question hard cap.

- `backend/app/services/interview_prep.py` now requests:
  - 6 technical questions
  - 4 behavioral questions
- Backend enforces max 10 total questions even if Gemini returns more.
- `core_topics` remains capped at 8.
- Existing non-empty `interview_prep_json` is not overwritten automatically; clear/regenerate is needed for old 5-question guides.
- Rebuilt and restarted backend.

Previous completed task:

Fixed interview prep JSON staying null after email sync moved a job to `interviewing`.

- Root cause: prep generation only ran in manual `PATCH /api/v1/jobs/{job_id}` path.
- Email sync uses `update_job_status()` directly, so email-classified `interviewing` jobs skipped prep generation.
- Added shared `backend/app/services/interview_prep.py`.
- Manual PATCH and email sync now both call `ensure_interview_prep_for_job()`.
- Increased Gemini HTTP timeout from 20s to configurable default 60s.
- Interview prep calls use `timeout_seconds=90` and `generation_config={"thinking_level": "low", "temperature": 0.2}`.
- Gemini response parser now accepts top-level `output_text` before falling back to `steps`.
- Rebuilt and restarted backend.
- Manually retried current interviewing job:
  - `12444709-44de-4540-be60-f6ddd0b0b5cd`
  - DB now has `interview_prep_json IS NULL = false`
  - `technical_questions` count is `3`
  - Backend log shows `job.interview_prep.generated`.

Previous completed task:

Implemented AI Interview Prep & Document Exporter.

- Added nullable `jobs.interview_prep_json JSONB` to first-run DB init and runtime schema repair.
- `PATCH /api/v1/jobs/{job_id}` now generates interview prep when status becomes `interviewing` and prep is empty.
- Gemini prompt returns structured JSON:
  - `core_topics`
  - `technical_questions`
  - `behavioral_questions`
- Backend stores generated prep JSON and includes it in job API payloads.
- Frontend job details dialog now shows:
  - `Download Mock Interview Prep` when interviewing prep exists.
  - `Generating Prep Guide...` while status update is pending and prep is not yet present.
- Added client-side `.txt` export using `Blob`, object URL, generated `<a>`, and filename `[Company]-[Title]-Prep.txt`.

## Files Changed

- `backend/app/api/jobs.py`
- `backend/app/services/gemini.py`
- `backend/app/services/interview_prep.py`
- `backend/app/workers/email_sync.py`
- `backend/app/core/db.py`
- `backend/app/services/job_status.py`
- `docker/db-init/01-init-db.sh`
- `frontend/src/types/job.ts`
- `frontend/src/lib/interview-prep.ts`
- `frontend/src/components/jobs/job-details-dialog.tsx`
- `AGENT_HANDOFF.md`

## Validation Performed

- `uv run python -m compileall app main.py` from `backend/` -> passed with escalation for Windows uv cache access.
- `npm.cmd run lint` from `frontend/` -> passed.
- `npm.cmd run typecheck` from `frontend/` -> passed.
- `npm.cmd run build` from `frontend/` -> passed with escalation after sandbox run timed out.
- `docker compose build backend frontend` -> passed.
- `docker compose up -d backend frontend` -> passed.
- `Invoke-WebRequest -UseBasicParsing http://localhost:8000/health` -> `{"status":"ok"}`.
- `Invoke-WebRequest -UseBasicParsing http://localhost:8000/api/v1/jobs` -> `200`.
- `Invoke-WebRequest -UseBasicParsing http://localhost:3000` -> `200`.
- `docker compose ps` -> backend healthy, frontend running, postgres healthy.
- `uv run python -m compileall app main.py` after email-sync fix -> passed.
- `docker compose build backend` after email-sync fix -> passed.
- `docker compose up -d backend` after email-sync fix -> passed.
- Manual PATCH retry for current job -> `interview_prep_json` populated.
- Postgres check -> `prep_is_null = f`, `technical_count = 3`.
- `uv run python -m compileall app main.py` after 10-question cap -> passed.
- `docker compose build backend` after 10-question cap -> passed.
- `docker compose up -d backend` after 10-question cap -> passed.
- `Invoke-WebRequest -UseBasicParsing http://localhost:8000/health` after 10-question cap -> `{"status":"ok"}`.

Notes:

- First non-escalated `uv` compile failed because sandbox could not access `C:\Users\Edward\AppData\Local\uv\cache`.
- First non-escalated `next build` timed out at 180s while starting; escalated rerun completed in ~24s.
- `git diff` check did not run in sandbox because Git did not recognize the root repository there; source validation above passed.

## Running Service State

- `talentpipeline-backend`: healthy, port `8000`
- `talentpipeline-frontend`: running, port `3000`
- `talentpipeline-postgres`: healthy, host port `5433`

## Known Notes

- Existing Docker DB gets `interview_prep_json` through `ensure_database_schema()` on backend startup.
- Fresh Docker DB gets column through `docker/db-init/01-init-db.sh`.
- Interview prep generation now happens for both dashboard PATCH route and direct `email_sync` status updates.
- If `GEMINI_API_KEY` is missing or Gemini fails, status update still succeeds and prep remains null.
- Frontend has moved to Next.js/TypeScript; old `frontend/src/app.js` and `index.html` no longer exist.

## Next Best Step

Rebuild/restart backend and frontend containers, then test:

- Move a job to `interviewing`.
- Confirm PATCH response includes `interview_prep_json`.
- Open details dialog.
- Download prep guide and inspect `.txt` formatting.
