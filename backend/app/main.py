"""Точка входа FastAPI."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.accounts import router as accounts_router
from backend.app.api.auth import router as auth_router
from backend.app.api.read_models import router as read_models_router
from backend.app.api.stages import router as stages_router
from backend.app.api.stand import enabled as stand_enabled
from backend.app.api.stand import log_request as stand_log_request
from backend.app.api.stand import router as stand_router
from backend.app.api.supervisor import router as supervisor_router
from backend.app.api.topic_proposals import router as topic_proposals_router
from backend.app.api.topics import router as topics_router
from backend.app.api.work_comments import router as comments_router
from backend.app.api.work_files import router as files_router
from backend.app.api.workflows import router as workflows_router
from backend.app.config import ENVIRONMENT

app = FastAPI(
    title="DiplomNavigator API",
    version="0.1.0",
    description="Сервис выбора и распределения тем выпускных работ",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        *(["http://127.0.0.1:5174", "http://127.0.0.1:5175"] if stand_enabled else []),
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(auth_router, prefix="/auth")
app.include_router(accounts_router)
app.include_router(topics_router)
app.include_router(topic_proposals_router)
app.include_router(supervisor_router)
app.include_router(read_models_router)
app.include_router(workflows_router)
app.include_router(stages_router)
app.include_router(comments_router)
app.include_router(files_router)
if stand_enabled:
    app.include_router(stand_router)
    app.middleware("http")(stand_log_request)


@app.get("/health", tags=["service"])
def health() -> dict[str, str]:
    """Проверка живости для docker healthcheck и мониторинга."""
    return {"status": "ok", "environment": ENVIRONMENT}
