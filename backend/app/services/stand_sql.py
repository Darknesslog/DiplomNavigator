"""Bounded SELECT diagnostics through a dedicated PostgreSQL reader."""

import os
import re
from datetime import date, datetime
from typing import Any

import psycopg
from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.engine import make_url

from backend.app.config import DATABASE_URL

READER_DSN = os.getenv("STAND_READER_DSN", "")
MAX_ROWS = 100


class SelectInput(BaseModel):
    sql: str = Field(min_length=1, max_length=5000)


class SelectResult(BaseModel):
    columns: list[str]
    rows: list[list[Any]]
    truncated: bool


def json_value(value):
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return str(value)


def execute_select(statement: str) -> SelectResult:
    statement = statement.strip().removesuffix(";")
    if not re.match(r"(?is)^(select|with)\b", statement):
        raise HTTPException(422, "Введите один SELECT или WITH … SELECT")
    if not READER_DSN:
        raise HTTPException(503, "Подключение SQL для чтения не настроено")
    database = make_url(DATABASE_URL)
    reader = make_url(READER_DSN)
    if (reader.host, reader.port, reader.database) != (
        database.host,
        database.port,
        database.database,
    ) or reader.username == database.username:
        raise HTTPException(503, "SQL требует отдельного пользователя текущего стенда")
    try:
        with psycopg.connect(
            READER_DSN,
            connect_timeout=3,
            options="-c statement_timeout=1500 -c lock_timeout=500 -c search_path=stand_read,pg_catalog",
        ) as connection:
            connection.read_only = True
            with connection.cursor() as cursor:
                # Extended protocol accepts a single statement, including a trailing semicolon.
                bounded = f"SELECT * FROM (\n{statement}\n) AS stand_query LIMIT {MAX_ROWS + 1}"
                cursor.execute(bounded, prepare=True)
                if cursor.description is None:
                    raise HTTPException(422, "Запрос должен возвращать результат SELECT")
                columns = [column.name for column in cursor.description]
                records = cursor.fetchmany(MAX_ROWS + 1)
                connection.rollback()
                return SelectResult(
                    columns=columns,
                    rows=[[json_value(value) for value in row] for row in records[:MAX_ROWS]],
                    truncated=len(records) > MAX_ROWS,
                )
    except psycopg.errors.QueryCanceled as exc:
        raise HTTPException(422, "Превышено время выполнения SELECT") from exc
    except (psycopg.errors.InsufficientPrivilege, psycopg.errors.ReadOnlySqlTransaction) as exc:
        raise HTTPException(403, "Доступны только представления стенда на чтение") from exc
    except psycopg.OperationalError as exc:
        raise HTTPException(503, "SQL-подключение недоступно") from exc
    except psycopg.Error as exc:
        detail = exc.diag.message_primary or "PostgreSQL отклонил запрос"
        raise HTTPException(422, detail[:240]) from exc
