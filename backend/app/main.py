import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.api.jobs import router as jobs_router
from app.core.db import ensure_database_schema
from app.core.logging import configure_logging, get_logger
from app.core.settings import get_settings
from app.workers.email_sync import EmailStatusSyncWorker

configure_logging()
settings = get_settings()
logger = get_logger(__name__)

app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)
app.include_router(health_router)
app.include_router(jobs_router, prefix="/api/v1")


@app.on_event("startup")
async def startup() -> None:
    ensure_database_schema()
    app.state.email_sync_worker = EmailStatusSyncWorker()
    app.state.email_sync_task = asyncio.create_task(app.state.email_sync_worker.run_forever())
    logger.info(
        "backend.startup",
        extra={
            "service": "backend",
            "environment": settings.environment,
            "database_host": settings.postgres_host,
            "database_name": settings.postgres_db,
        },
    )


@app.on_event("shutdown")
async def shutdown() -> None:
    worker = getattr(app.state, "email_sync_worker", None)
    task = getattr(app.state, "email_sync_task", None)

    if worker:
        worker.stop()

    if task:
        await task


@app.get("/api/v1")
async def root() -> dict[str, str]:
    return {"service": settings.app_name, "status": "ok"}
