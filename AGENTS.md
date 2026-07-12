# AGENTS.md

Shared rulebook for every agent working on TalentPipeline.

## Pre-requisite

Ensure to read .agents folder and activate `$caveman full` this will allow us to use fewer tokens.

## Read Order

1. Read this file first for operating rules.
2. Read `CONTEXT.md` for project architecture, current behavior, and design direction.
3. Read `AGENT_HANDOFF.md` for the latest live state before making changes.
4. Inspect the relevant source files before editing.

## Mission

Build TalentPipeline into a reliable local-first job application tracker:

- Browser extension extracts job posting data.
- Backend normalizes and persists jobs.
- Frontend displays and manages the pipeline.
- Docker Compose runs the full stack locally on Windows.

## Non-Negotiable Rules

- Do not overwrite user work or unrelated changes.
- Keep host-facing automation Windows-friendly. Prefer PowerShell for Windows setup.
- Keep Docker as the default runtime boundary for the app stack.
- Use `uv` for all backend dependency management.
- Keep extension code plain JavaScript and Manifest V3.
- Keep logs structured and explicit across backend, frontend, and extension.
- Do not store secrets in source files. Use `.env` and `.env.example`.
- Update `AGENT_HANDOFF.md` at the end of each meaningful task so the next agent can resume cleanly.

## Editing Guidelines

- Make focused changes that match existing project patterns.
- Prefer backend normalization for shared data rules so all clients benefit.
- Prefer explicit, readable code over clever abstractions.
- Keep file paths and commands Windows-compatible in docs unless a script runs inside a Linux container.
- Use ASCII in docs and source unless there is a strong reason not to.

## Validation Expectations

Run the narrowest checks that prove the change:

- Backend Python syntax:
  ```powershell
  cd backend
  uv run python -m compileall app main.py
  ```

- Docker services:
  ```powershell
  docker compose ps
  docker compose logs -f backend
  ```

- API health:
  ```powershell
  Invoke-WebRequest -UseBasicParsing http://localhost:8000/health
  Invoke-WebRequest -UseBasicParsing http://localhost:8000/api/v1/jobs
  ```

- Frontend:
  ```powershell
  Invoke-WebRequest -UseBasicParsing http://localhost:3000
  ```

- Extension JavaScript:
  ```powershell
  node --check extension\popup.js
  node --check extension\background.js
  node --check extension\parsers.js
  ```

## Service Ownership

- `backend/`: FastAPI app, settings, structured logging, database persistence, API normalization.
- `frontend/`: Static JavaScript dashboard served by Nginx.
- `extension/`: Current Chrome extension used for extracting LinkedIn, JobStreet, Indeed, and Bossjob postings.
- `docker/`: Dockerfiles, Nginx config, PostgreSQL initialization.
- Root scripts: Windows and shell onboarding wrappers.

## Handoff Rule

At task completion, overwrite `AGENT_HANDOFF.md` with:

- Current task outcome.
- Files changed.
- Validation performed.
- Running service state.
- Known issues or next steps.

Keep `AGENT_HANDOFF.md` live and concise. Historical detail belongs in commits, not the handoff.
