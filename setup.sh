#!/usr/bin/env sh
set -eu

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

env_value() {
  key="$1"
  grep -E "^${key}=" .env | tail -n 1 | cut -d '=' -f 2-
}

require_command docker

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  echo "Missing Docker Compose. Install Docker Compose v2 or docker-compose." >&2
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Review secrets before production use."
fi

POSTGRES_DB="$(env_value POSTGRES_DB)"
POSTGRES_USER="$(env_value POSTGRES_USER)"
POSTGRES_PORT="$(env_value POSTGRES_PORT)"
BACKEND_PORT="$(env_value BACKEND_PORT)"
FRONTEND_PORT="$(env_value FRONTEND_PORT)"

echo "Starting TalentPipeline..."
$COMPOSE up --build -d

cat <<EOF

TalentPipeline setup complete
Backend:  http://localhost:${BACKEND_PORT:-8000}
Frontend: http://localhost:${FRONTEND_PORT:-3000}
Database: localhost:${POSTGRES_PORT:-5432}/${POSTGRES_DB} as ${POSTGRES_USER}

Useful commands:
  $COMPOSE ps
  $COMPOSE logs -f backend
  $COMPOSE down
EOF
