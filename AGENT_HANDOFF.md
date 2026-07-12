# AGENT_HANDOFF.md

Live handoff state for the next agent. Overwrite this file at the end of each meaningful task.

## Current State

TalentPipeline runs locally through Docker Compose:

- Backend: `http://localhost:8000`
- Frontend: `http://localhost:3000`
- PostgreSQL host port: `localhost:5433` -> container `5432`

Current flow:

```text
extension capture -> POST /api/v1/jobs -> FastAPI -> PostgreSQL -> Next.js Kanban dashboard
email sync rule -> hourly IMAP poll -> Gemini status classification -> job status/history update -> SSE dashboard refresh
```

## Last Completed Task

Updated LinkedIn XPath/CSS fallbacks for location and description extraction.

- LinkedIn description now explicitly prefers `#job-details`.
- LinkedIn location now tries this XPath first:
  `/html/body/div[6]/div[3]/div[4]/div/div/main/div/div[2]/div[2]/div/div[2]/div/div[2]/div[1]/div/div[1]/div/div[1]/div/div[3]/div/span/span[1]`
- Then falls back to:
  `/html/body/div[1]/div[2]/div[2]/div[2]/main/div/div[2]/div/div[2]/div/div[2]/div/div/div/div[1]/div/div[2]/div/div[1]/p/span[1]`
- LinkedIn description XPath fallback remains:
  `/html/body/div[7]/div[3]/div[4]/div/div/main/div/div[2]/div[2]/div/div[2]/div/div[2]/div[1]/div/div[4]/article`
- Existing CSS selectors still run first; XPath only fills gaps.

Previous completed task:

Fixed extracted jobs overwriting the only row due to invalid LinkedIn source URLs.

- Root cause: extension was sending `https://www.linkedin.com/undefined` as `source_url`.
- Backend upsert is idempotent on `source_url`, so every capture with that same invalid URL updated the same row.
- Added LinkedIn-specific extension source URL extraction:
  - `/jobs/view/<id>` -> canonical `https://www.linkedin.com/jobs/view/<id>`
  - search pages with `currentJobId=<id>` -> canonical view URL
  - selected job links with `/jobs/view/` or `currentJobId=`
- Hardened extension `absoluteUrl()` to reject missing, `undefined`, and `null` values.
- Added backend guardrail: invalid source URLs like blank/`undefined`/`null`/`/undefined` become unique internal `urn:talentpipeline:missing-source-url:<uuid>` values so they cannot overwrite all jobs.
- Existing bad row remains with `source_url = https://www.linkedin.com/undefined`; user can delete it manually if unwanted.

Previous completed task:

Migrated frontend from vanilla HTML/CSS/JS to a polished Next.js App Router dashboard.

- Added Next.js App Router, React, TypeScript, Tailwind CSS, shadcn-style Radix primitives, and Lucide React.
- Preserved backend API contracts:
  - `GET /health`
  - `GET /api/v1/jobs`
  - `PATCH /api/v1/jobs/:id`
  - `DELETE /api/v1/jobs/:id`
  - `DELETE /api/v1/jobs`
  - `EventSource /api/v1/jobs/events`
- Preserved `NEXT_PUBLIC_TALENTPIPELINE_API_URL` with `http://localhost:8000` fallback.
- Added typed API layer, typed job/activity models, structured TypeScript logger, status config, `useJobs`, and `useJobEvents`.
- Redesigned app shell, metrics, Kanban lanes/cards, activity feed, job details dialog, email sync panel, status selector, delete job dialog, and high-friction delete-all dialog.
- Preserved realtime SSE refresh behavior with debounced reload and cleanup on unmount.
- Converted Docker frontend build to static-export Next.js served by Nginx.
- Removed obsolete vanilla frontend files.
- Added `.gitignore` for Node/Next build artifacts and `.env`.
- Updated `README.md` and `CONTEXT.md`.
- Built and restarted frontend container; new frontend is serving at `http://localhost:3000`.

Previous completed task:

Improved email sync safety for same-company jobs and rejection emails.

## Files Added

- `.gitignore`
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/next.config.mjs`
- `frontend/tsconfig.json`
- `frontend/next-env.d.ts`
- `frontend/postcss.config.mjs`
- `frontend/tailwind.config.ts`
- `frontend/components.json`
- `frontend/eslint.config.mjs`
- `frontend/src/app/globals.css`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/page.tsx`
- `frontend/src/components/**`
- `frontend/src/hooks/use-jobs.ts`
- `frontend/src/hooks/use-job-events.ts`
- `frontend/src/lib/api.ts`
- `frontend/src/lib/constants.ts`
- `frontend/src/lib/logger.ts`
- `frontend/src/lib/status-config.ts`
- `frontend/src/lib/utils.ts`
- `frontend/src/types/activity.ts`
- `frontend/src/types/job.ts`

## Files Modified

- `backend/app/api/jobs.py`
- `docker/frontend/Dockerfile`
- `extension/parsers.js`
- `README.md`
- `CONTEXT.md`
- `AGENT_HANDOFF.md`

## Files Removed

- `frontend/index.html`
- `frontend/src/app.js`
- `frontend/src/logger.js`
- `frontend/src/styles.css`

## Validation Performed

- `node --check extension/parsers.js`
- `uv run python -m compileall app main.py`
- Direct smoke test:
  - `normalize_source_url('https://www.linkedin.com/undefined')` returns unique `urn:talentpipeline:missing-source-url:<uuid>`
  - LinkedIn `currentJobId=1234567890` returns `https://www.linkedin.com/jobs/view/1234567890`
- `npm.cmd install`
- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run build`
- `docker compose build frontend`
  - Tool timed out at 180s, but image completed successfully (`automate_job_application-frontend latest` created).
- `docker compose up -d frontend`
- `Invoke-WebRequest -UseBasicParsing http://localhost:3000` -> `200`
- `Invoke-WebRequest -UseBasicParsing http://localhost:8000/health` -> `{"status":"ok"}`
- `Invoke-WebRequest -UseBasicParsing http://localhost:8000/api/v1/jobs` -> `200`
- `docker compose ps` shows frontend running from `automate_job_application-frontend`.

Notes:

- `next build` needed escalation because Windows denied Next build artifact writes under `.next`.
- `next lint` is deprecated/interactive in Next 15; lint was migrated to ESLint CLI.
- Local preview is also available at `http://127.0.0.1:3001` from a Next dev server started during this task.
- Full manual browser QA across mobile/tablet was not completed; build and endpoint checks passed.

## Running Service State

Last observed:

- `talentpipeline-backend`: healthy, port `8000`
- `talentpipeline-frontend`: running, port `3000`
- `talentpipeline-postgres`: healthy, host port `5433`

## Known Notes

- Frontend Docker uses `npm ci`, builds the static export, and serves `frontend/next-build` through Nginx.
- Static export API calls go directly to backend; no Next route handlers/proxies were added.
- `NEXT_PUBLIC_TALENTPIPELINE_API_URL` can override the local API URL at build time.
- NPM audit reported 2 moderate vulnerabilities in installed frontend dependency tree; no audit fix was applied.

## Next Best Step

Open `http://localhost:3000`, check desktop/mobile layout, then test:

- Status selector patch
- Details dialog
- Email sync rule save
- Single delete
- Delete all confirmation
- Extension extraction triggering SSE refresh
- Email sync triggering SSE refresh
