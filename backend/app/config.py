"""Настройки приложения из переменных окружения.

Файл `.env` читается только локально (в Docker переменные приходят из compose),
поэтому вызов `load_dotenv()` безопасен и ничего не перетирает: существующие
переменные окружения имеют приоритет.
"""

from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()

DEBUG: bool = os.getenv("DEBUG", "false").lower() in {"1", "true", "yes"}
SECRET_KEY: str = os.getenv("SECRET_KEY", "")
ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

DEFAULT_DATABASE_URL = (
    "postgresql+psycopg://diplom_user:diplom_password@localhost:5432/diplom_navigator"
)
DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)

ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
LOGIN_MAX_ATTEMPTS: int = 3
LOGIN_COOLDOWN_MINUTES: int = int(os.getenv("LOGIN_COOLDOWN_MINUTES", "15"))
APPLICATION_DECISION_TIMEOUT_MINUTES: int = int(
    os.getenv("APPLICATION_DECISION_TIMEOUT_MINUTES", "2")
)
ATTENTION_INACTIVITY_RATIO: float = float(os.getenv("ATTENTION_INACTIVITY_RATIO", "0.8"))
JWT_ISSUER: str = "diplomnavigator"
JWT_AUDIENCE: str = "diplomnavigator-api"

if (
    ACCESS_TOKEN_EXPIRE_MINUTES <= 0
    or LOGIN_COOLDOWN_MINUTES <= 0
    or APPLICATION_DECISION_TIMEOUT_MINUTES <= 0
):
    raise ValueError("Token lifetime, login cooldown, and application timeout must be positive")
if not 0 < ATTENTION_INACTIVITY_RATIO < 1:
    raise ValueError("Attention inactivity ratio must be greater than 0 and less than 1")
