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
dashboard tabs -> board view or funnel analytics view
header AI provider toggle -> LiteLLM switchboard -> resume optimizer -> JSONB resume recommendations
plain text or uploaded DOCX resume -> Harvard template generator -> downloadable DOCX
email sync DB outage -> concise warning -> retry after short backoff
```

## Last Completed Task

Adjusted Harvard resume experience entry caps.

- `backend/app/services/resume_document.py` now decides rendered experience count by actual history length:
  - 0 experience entries -> render 0
  - 1-3 experience entries -> render all
  - 4 experience entries -> render 4
  - 5+ experience entries -> render top 5
- This avoids hiding short work histories and reduces unexplained employment gaps while still keeping long histories bounded.
- Smoke check confirmed rendered counts: `(0,0)`, `(1,1)`, `(3,3)`, `(4,4)`, `(5,5)`, `(7,5)`.

Previous completed task:

Grouped Harvard resume skills for better bottom-page scanability.

- `backend/app/services/resume_document.py` now renders technical skills as grouped rows instead of one dense `Technical:` line.
- Skill grouping is deterministic from the AI-provided technical list:
  - Languages
  - Frameworks
  - Databases & Cloud
  - Tools
  - AI/ML
  - Technical fallback
  - Spoken Languages when present
  - Interests
- This fills bottom-page space with real information and improves recruiter scanability without adding artificial spacing.
- Smoke check confirmed screenshot-style skills become grouped lines:
  - `Languages: Python, C/C++, C#, JavaScript, HTML/CSS`
  - `Frameworks: Django, FastAPI`
  - `Databases & Cloud: SQL (Postgres, Sqlite3), Google Cloud Platform`
  - `Tools: Git, Docker, VS Code, Visual Studio, PyCharm`
  - `AI/ML: TensorFlow`
  - `Interests: Web and Desktop Development, Backend Development, Machine Learning / Deep Learning / AI`

Previous completed task:

Reverted artificial Harvard spacing; kept content-fill.

- `backend/app/services/resume_document.py` no longer uses adaptive spacious/balanced spacing profiles.
- Restored compact Harvard layout values:
  - body: 10.5 pt
  - name: 20 pt
  - section heading: 12 pt
  - line spacing: 1
  - contact after: 6 pt
  - section before/after: 6 pt / 2 pt
  - entry gap: 2 pt
  - bullet after: 0 pt
- Kept the source-backed content-fill behavior:
  - extra supported role bullets
  - projects
  - additional section for certifications/awards/training/etc.
- Prompt now explicitly says to fill with relevant source-backed content, not empty spacing or filler text.
- Smoke check confirmed compact spacing values, valid DOCX bytes, project rendered, additional content rendered, fourth supported bullet rendered, and weak filler interests removed.

Previous completed task:

Added source-backed resume content fill before spacing.

- `backend/app/services/resume_document.py` prompt now tells the AI to fill the one-page resume with relevant original-resume content.
- The prompt asks for source-backed projects, certifications, awards, hackathons, publications, leadership, activities, or training when present.
- Recent/relevant roles can now include up to four concise bullets when supported by the baseline resume.
- Added an `additional` JSON section for certifications/awards/training/other useful original-resume content.
- DOCX renderer now supports:
  - more generous caps for short/normal resumes
  - projects up to 3 entries/3 bullets when space allows
  - experience bullets up to 4 when space allows
  - `Additional` section rendered before skills
- `frontend/src/types/job.ts` now includes optional `harvard_resume_json.additional`.
- Smoke check confirmed valid DOCX bytes, project content rendered, additional content rendered, fourth supported bullet rendered, and weak filler interests still filtered.

Previous completed task:

Added adaptive Harvard resume page-fill spacing.

- `backend/app/services/resume_document.py` now estimates resume density before generating the DOCX.
- Superseded by latest task: adaptive spacing was removed because it looked visually padded.
- Short and normal one-page resumes use a spacious profile so the content expands lower on the page instead of ending around mid-page:
  - body: 11 pt
  - name: 22 pt
  - line spacing: 1.12
  - section spacing: larger before/after headings
  - entry gaps: 10 pt
  - bullet spacing: 2 pt
- Medium resumes use a balanced profile.
- Dense resumes keep the previous compact profile to avoid spilling past one page.
- Screenshot-shaped sample with education, 3 experience entries, and skills now resolves to the spacious profile.
- Smoke check confirmed valid DOCX bytes, spacious profile selection, and weak filler interests still removed.

Previous completed task:

Tightened Harvard resume output after screenshot review.

- `backend/app/services/resume_document.py` now produces a denser, cleaner one-page Harvard-style layout.
- Sets:
  - name: Times New Roman, 20 pt, bold, centered
  - contact: Times New Roman, 10 pt, centered
  - section headings: Times New Roman, 12 pt, bold, centered
  - body text: Times New Roman, 10.5 pt
  - page margins: top `0.25"`, bottom `0.35"`, left/right `0.5"`
- Tightened name/contact/heading/entry spacing to reduce the large empty top and bottom gaps seen in the generated DOCX.
- Organization/location and role/date rows use right-aligned Word tab stops.
- Company/role/date hierarchy uses selective bold instead of over-bolding entire sections.
- Skills line now bolds only the label, not every skill.
- Skills section now filters generic filler interests such as proactive, adaptability, time management, hardworking, and team player.
- AI resume prompt now discourages generic soft-skill interests and asks for compact coursework only when relevant.
- Bullets use the template's real list paragraph pattern and preserve order before `sectPr`.
- Added smoke checks confirming:
  - valid DOCX bytes
  - compact margins
  - expected content ordering
  - weak filler interests removed

Previous completed task:

Fixed Harvard DOCX generic formatting output.

- `backend/app/services/resume_document.py` now preserves paragraph formatting by clearing only paragraph content while keeping paragraph properties.
- Preserves first-run formatting when replacing template text.
- Removes leftover template hyperlink/text artifacts from cloned paragraphs.
- Uses Word tab characters for left/right Harvard lines instead of pipe separators.
- Adds cloned template spacer paragraphs between sections/entries for proper visual breaks.
- Smoke test now confirms:
  - name remains centered/bold
  - contact remains centered
  - headings remain centered/bold per template
  - organization/title lines use tabs
  - bullets retain `List Paragraph` style

Previous completed task:

Improved Harvard resume DOCX filename handling, template fidelity, and truthfulness guardrails.

- Backend CORS now exposes `Content-Disposition` so frontend can read server-provided download filenames.
- DOCX response now sends `Content-Disposition` with both `filename` and `filename*`.
- Harvard DOCX builder now clones paragraph slots from `harvard_template.docx` instead of creating generic paragraphs.
- Removed manual margin/style overrides that drifted from the template.
- Builder now preserves template paragraph-level layout for:
  - name
  - contact
  - section headings
  - organization/title lines
  - bullets
  - skills
- AI prompt now requires source-supported fields and instructs model to leave missing dates, locations, employers, metrics, links, and credentials blank.
- DOCX smoke test confirms generated output is a valid DOCX payload and expected paragraph sequence.

Previous completed task:

Fixed Harvard resume download crash caused by reserved logging key.

- `backend/app/api/jobs.py` no longer uses `filename` in `logger.info(..., extra=...)`.
- Renamed structured log field to `download_filename`.
- This fixes:
  - `KeyError: "Attempt to overwrite 'filename' in LogRecord"`

Previous completed task:

Made email sync resilient to transient PostgreSQL connection refusal.

- `backend/app/workers/email_sync.py` now catches `psycopg.OperationalError` separately.
- Logs `email_sync.database_unavailable` as a warning without a full traceback.
- Retries after `min(60, EMAIL_SYNC_INTERVAL_SECONDS)` instead of waiting the full sync interval.
- This addresses errors like:
  - `connection failed: connection to server ... port 5432 failed: Connection refused`

Previous completed task:

Added Harvard-template DOCX resume export to the resume optimizer.

- Uses existing template at `backend/app/template/harvard_template.docx`.
- Added backend dependencies:
  - `python-docx`
  - `python-multipart`
- Added `backend/app/services/resume_document.py`:
  - extracts text from uploaded `.docx`
  - asks selected LiteLLM provider for Harvard-style structured resume JSON
  - omits empty sections
  - targets one-page output by trimming section/item counts
  - fills a copy of the Harvard DOCX template and returns bytes
- Added `POST /api/v1/jobs/{job_id}/optimize-resume/document`.
  - Accepts multipart form with `provider`, `baseline_resume`, and optional `resume_file`.
  - Supports `.docx` and `.txt` uploads.
  - Returns downloadable `.docx`.
- Added `harvard_resume_json JSONB` to fresh DB init and runtime schema repair.
- Frontend details dialog now supports:
  - pasted plain text resume
  - uploaded `.docx`/`.txt`
  - `Download Harvard DOCX`
- Existing `Optimize Resume` recommendation flow still works.

Previous task in same working tree:

- Added pinned backend dependency `litellm==1.82.6`.
- Reworked `ai_factory.py` to use `litellm.completion()`.
- Provider UI controls backend provider selection:
  - `gemini` maps to LiteLLM model `gemini/<GEMINI_MODEL>`.
  - `openai` maps to LiteLLM model `openai/<OPENAI_MODEL>`.

## Files Changed

- `.env.example`
- `backend/app/api/jobs.py`
- `backend/app/core/db.py`
- `backend/app/core/settings.py`
- `backend/app/services/ai_factory.py`
- `backend/app/services/resume_document.py`
- `backend/app/services/interview_prep.py`
- `backend/app/services/job_status.py`
- `backend/app/workers/email_sync.py`
- `backend/pyproject.toml`
- `backend/uv.lock`
- `docker-compose.yml`
- `docker/db-init/01-init-db.sh`
- `frontend/src/components/dashboard/dashboard-client.tsx`
- `frontend/src/components/jobs/job-details-dialog.tsx`
- `frontend/src/components/layout/app-header.tsx`
- `frontend/src/hooks/use-jobs.ts`
- `frontend/src/lib/api.ts`
- `frontend/src/types/job.ts`
- `AGENT_HANDOFF.md`

## Validation Performed

- `uv run python -m compileall app main.py` after logging key fix -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after Harvard template fidelity fix -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after DOCX run-formatting fix -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after Harvard visual polish pass -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after screenshot-driven Harvard spacing/filter pass -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after adaptive Harvard page-fill spacing -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after source-backed content-fill changes -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after reverting adaptive spacing -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after grouped skills change -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` after experience cap change -> passed with escalation for Windows uv cache access.
- Harvard DOCX builder smoke test after fidelity fix -> produced valid ZIP/DOCX bytes with expected paragraphs.
- Harvard DOCX builder smoke test after run-formatting fix -> confirmed centered/bold/tab/list styles survive.
- Harvard DOCX builder smoke test after visual polish pass -> confirmed name/contact/headings/body/tab/bullet/skills hierarchy.
- Harvard DOCX builder smoke test after screenshot-driven spacing/filter pass -> confirmed valid ZIP/DOCX bytes, top margin `0.25"`, left margin `0.5"`, and weak filler interests removed.
- Harvard DOCX builder smoke test after adaptive page-fill spacing -> screenshot-shaped sample selected 11 pt spacious profile with 1.12 line spacing, 14 pt section-before spacing, 10 pt entry gaps, and valid ZIP/DOCX bytes.
- Harvard DOCX builder smoke test after source-backed content-fill changes -> confirmed valid ZIP/DOCX bytes, rendered project section, rendered additional section, included fourth supported experience bullet, and still removed weak filler interest.
- Harvard DOCX builder smoke test after reverting adaptive spacing -> confirmed compact values: body 10.5 pt, name 20 pt, section 12 pt, line spacing 1, section-before 6 pt, entry gap 2 pt, bullet-after 0 pt; content-fill still rendered project/additional/fourth bullet.
- Harvard DOCX builder smoke test after grouped skills change -> confirmed valid ZIP/DOCX bytes and grouped skill rows render as expected.
- Harvard DOCX builder smoke test after experience cap change -> confirmed actual rendered experience entries follow 0->0, 1->1, 3->3, 4->4, 5->5, 7->5.
- `npm.cmd run lint` after filename/template fix -> passed.
- `npm.cmd run typecheck` after filename/template fix -> passed.
- `npm.cmd run build` after filename/template fix -> sandbox run timed out while starting; escalated rerun passed.
- `uv add python-docx python-multipart` from `backend/` -> passed with escalation for network/cache access.
- `uv run python -m compileall app main.py` after email sync DB retry fix -> passed with escalation for Windows uv cache access.
- `uv run python -m compileall app main.py` from `backend/` -> passed with escalation for Windows uv cache access.
- DOCX smoke test via `build_harvard_resume_docx()` -> produced valid ZIP/DOCX bytes.
- `npm.cmd run lint` from `frontend/` -> passed.
- `npm.cmd run typecheck` from `frontend/` -> passed.
- `npm.cmd run build` from `frontend/` -> sandbox run timed out while starting; escalated rerun passed.
- Attempted document render QA using documents skill renderer -> failed because LibreOffice/`soffice` executable was not available.
- `git -c safe.directory=D:/CodingProjects/python/automate_job_application status --short` -> expected modified files plus unrelated untracked `repomix-output.xml`; `backend/app/template/` is untracked but contains the user-provided Harvard template.

## Running Service State

- Services were not rebuilt or restarted for this task.
- Last known from previous handoff:
  - `talentpipeline-backend`: healthy, port `8000`
  - `talentpipeline-frontend`: running, port `3000`
  - `talentpipeline-postgres`: healthy, host port `5433`

## Known Notes

- Existing DB gets `resume_tweaks_json` and `harvard_resume_json` through `ensure_database_schema()` on backend startup.
- Fresh DB gets both JSONB columns through `docker/db-init/01-init-db.sh`.
- Optimizer/export requires either `GEMINI_API_KEY` or `OPENAI_API_KEY`.
- `OPENAI_MODEL` default is `gpt-4o-mini`; `GEMINI_MODEL` default remains `gemini-3.5-flash`.
- LiteLLM is pinned to `1.82.6`; avoid `1.82.7` and `1.82.8`.
- DOCX generator preserves Harvard-inspired structure/styles from the provided template, but visual render QA could not be completed without LibreOffice.
- Latest DOCX builder avoids `paragraph.text = ...` because that stripped run-level formatting and left some non-run template artifacts behind.
- Current DOCX builder intentionally applies classic Harvard typography directly for visual polish instead of keeping the template's odd placeholder indents.
- Filename should now use server-generated `<Company>-<Job-Title>-Harvard-Resume.docx` instead of frontend fallback `Harvard-Resume.docx`.
- Email sync now treats PostgreSQL connection refusal as transient and retries quickly.
- `repomix-output.xml` is untracked and was not touched.

## Next Best Step

Rebuild/restart backend and frontend containers, then verify:

- Header provider dropdown persists after refresh.
- Open job details.
- Paste plain text resume or upload `.docx`.
- Click `Download Harvard DOCX`.
- Confirm provider routes through LiteLLM and downloaded DOCX opens cleanly in Word.
