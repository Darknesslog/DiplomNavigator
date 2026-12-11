"""Operator controls for the isolated synthetic rehearsal database."""

import os
from collections import deque
from datetime import UTC, datetime, timedelta
from io import BytesIO
from secrets import compare_digest, token_hex
from threading import Lock
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, UploadFile
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.engine import make_url

from backend.app.api.work_files import upload_file
from backend.app.config import DATABASE_URL, ENVIRONMENT
from backend.app.dependencies import CurrentUser, DbSession
from backend.app.models import (
    AcademicPeriod,
    Application,
    Assignment,
    AssignmentStatus,
    PeriodStatus,
    Topic,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.schemas.accounts import StudentCreate
from backend.app.schemas.application import ApplicationCreate
from backend.app.schemas.management import ManualAssignmentCreate
from backend.app.schemas.stages import TopicStageCreate
from backend.app.schemas.supervisor import ApplicationDecision
from backend.app.schemas.topic import TopicCreate, TopicStatusUpdate
from backend.app.services.account_management import create_student
from backend.app.services.application import create_application
from backend.app.services.management import cancel_assignment, manually_assign
from backend.app.services.stages import (
    accept_assignment_stage,
    change_individual_deadline,
    receive_submission,
    submit_assignment_stage,
)
from backend.app.services.supervisor import decide_application
from backend.app.services.topic import create_topic, moderate_topic

router = APIRouter(prefix="/stand", tags=["Rehearsal stand"])
operator_key = os.getenv("STAND_OPERATOR_KEY", "")
enabled = (
    ENVIRONMENT == "rehearsal"
    and len(operator_key) >= 32
    and make_url(DATABASE_URL).database == "dn_candidate"
)
TOPIC_PREFIX = "[Стенд] "
DEMO_FILE = "demo-note.txt"


def operator(key: Annotated[str, Header(alias="X-Stand-Key")] = "") -> None:
    if not compare_digest(key.encode(), operator_key.encode()):
        raise HTTPException(403, "Требуется ключ организатора")


def fixture_user(user: User) -> bool:
    return user.email.endswith("@example.com") and user.email.startswith(("seed.", "stand."))


class Presence(BaseModel):
    session: str = Field(pattern=r"^[a-f0-9]{32}$")
    screen: str = Field(max_length=180, pattern=r"^/[a-zA-Z0-9/_-]*$")
    request: str = Field(default="", max_length=220)


class SessionInfo(Presence):
    role: UserRole
    user_id: int
    seen: datetime


class Row(BaseModel):
    id: int
    label: str


class Result(BaseModel):
    message: str


class Overview(BaseModel):
    sessions: list[SessionInfo]
    works: list[Row]
    topics: list[Row]
    students: list[Row]
    applications: list[Row]
    changes: list[str]


class Command(BaseModel):
    action: Literal[
        "deadline",
        "submit_stage",
        "receive",
        "accept",
        "demo_file",
        "topic",
        "publish_topic",
        "archive_topic",
        "student",
        "deactivate",
        "activate",
        "apply",
        "approve",
        "reject",
        "assign",
        "cancel",
    ]
    primary: int | None = Field(default=None, gt=0)
    secondary: int | None = Field(default=None, gt=0)
    text: str = Field(default="", max_length=180)
    due_at: AwareDatetime | None = None
    session: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")


sessions: dict[str, SessionInfo] = {}
changes: deque[str] = deque(maxlen=50)
state_lock = Lock()
command_lock = Lock()


@router.post("/presence", response_model=Result)
def presence(data: Presence, actor: CurrentUser) -> Result:
    if not fixture_user(actor):
        raise HTTPException(403, "Только тестовые аккаунты")
    now = datetime.now(UTC)
    with state_lock:
        expired = [
            key for key, value in sessions.items() if now - value.seen > timedelta(minutes=2)
        ]
        for key in expired:
            del sessions[key]
        if data.session not in sessions and len(sessions) >= 100:
            raise HTTPException(429, "Достигнут лимит тестовых сессий")
        sessions[data.session] = SessionInfo(
            **data.model_dump(), role=actor.role, user_id=actor.id, seen=now
        )
    return Result(message="Сессия обновлена")


def users(db: DbSession) -> list[User]:
    return [
        user
        for user in db.scalars(
            select(User).where(User.email.like("%@example.com")).order_by(User.id)
        )
        if fixture_user(user)
    ]


def allow_topic(topic: Topic | None) -> Topic:
    if topic is None or not fixture_user(topic.supervisor.user):
        raise HTTPException(404, "Тестовая тема не найдена")
    return topic


def allow_student(user: User | None) -> User:
    if user is None or not fixture_user(user) or user.role != UserRole.STUDENT or not user.student:
        raise HTTPException(404, "Тестовый студент не найден")
    return user


def head_for(db: DbSession, department_id: int | None) -> User:
    for user in users(db):
        if (
            user.is_active
            and user.role == UserRole.ZAVKAF
            and user.teacher
            and user.teacher.department_id == department_id
        ):
            return user
    raise HTTPException(409, "Для кафедры нет тестового завкафедрой")


@router.get("/overview", dependencies=[Depends(operator)], response_model=Overview)
def overview(db: DbSession) -> Overview:
    fixtures = users(db)
    with state_lock:
        recent = [
            item
            for item in sessions.values()
            if datetime.now(UTC) - item.seen < timedelta(minutes=2)
        ]
        history = list(changes)
    return Overview(
        sessions=recent,
        changes=history[::-1],
        students=[
            Row(id=u.id, label=f"{u.email} · {'активен' if u.is_active else 'отключён'}")
            for u in fixtures
            if u.role == UserRole.STUDENT
        ],
        topics=[
            Row(id=t.id, label=f"{t.title} · {t.status}")
            for t in db.scalars(select(Topic).order_by(Topic.id.desc()).limit(100))
            if fixture_user(t.supervisor.user)
        ],
        works=[
            Row(
                id=w.id,
                label=f"{w.topic.title} · {w.student.user.email} · этапы "
                + ", ".join(f"{p.topic_stage_id}: {p.title}" for p in w.stage_progress),
            )
            for w in db.scalars(
                select(Assignment).where(Assignment.status == AssignmentStatus.ACTIVE)
            )
            if fixture_user(w.student.user) and fixture_user(w.supervisor.user)
        ],
        applications=[
            Row(id=a.id, label=f"{a.topic.title} · {a.student.user.email} · {a.status}")
            for a in db.scalars(select(Application).order_by(Application.id.desc()).limit(100))
            if fixture_user(a.student.user) and fixture_user(a.topic.supervisor.user)
        ],
    )


def work_command(db: DbSession, command: Command) -> str:
    work = db.get(Assignment, command.primary) if command.primary else None
    if (
        work is None
        or work.status != AssignmentStatus.ACTIVE
        or not fixture_user(work.supervisor.user)
    ):
        raise HTTPException(404, "Активная тестовая работа не найдена")
    student = allow_student(work.student.user)
    teacher = work.supervisor.user
    if command.action == "cancel":
        cancel_assignment(db, head_for(db, work.topic.department_id), work.id, "Сброс сценария")
        return f"Закрепление {work.id} отменено"
    if command.action == "demo_file":
        file = UploadFile(BytesIO(b"DiplomNavigator rehearsal fixture\n"), filename=DEMO_FILE)
        attachment = upload_file(work.id, file, db, student)
        return f"Добавлен файл {attachment.id} к работе {work.id}"
    stage = next((p for p in work.stage_progress if p.topic_stage_id == command.secondary), None)
    if stage is None:
        raise HTTPException(404, "Этап не найден")
    if command.action == "deadline":
        before = stage.due_at
        due = command.due_at or datetime.now(UTC) - timedelta(days=1)
        change_individual_deadline(db, teacher, work.id, stage.topic_stage_id, due)
        return f"Работа {work.id}, этап {stage.topic_stage_id}. Срок {before.isoformat()} → {due.isoformat()}"
    if command.action == "submit_stage":
        submit_assignment_stage(
            db, student, work.id, stage.topic_stage_id, command.text or DEMO_FILE
        )
    elif command.action == "receive":
        if not stage.submissions:
            raise HTTPException(409, "Сначала отправьте материал")
        receive_submission(db, teacher, work.id, stage.topic_stage_id, stage.submissions[-1].id)
    else:
        accept_assignment_stage(db, teacher, work.id, stage.topic_stage_id, command.text or None)
    return f"Работа {work.id}, этап {stage.topic_stage_id}. Выполнено {command.action}"


def account_command(db: DbSession, command: Command) -> str:
    student = allow_student(db.get(User, command.primary) if command.primary else None)
    if command.action == "student":
        profile = student.student
        head = head_for(db, profile.department_id)
        email = f"stand.{token_hex(5)}@example.com"
        password = os.getenv("SEED_PASSWORD", "")
        if len(password) < 12:
            raise HTTPException(409, "Задайте пароль тестовых аккаунтов")
        result = create_student(
            StudentCreate(
                email=email,
                password=password,
                first_name="Студент",
                last_name=command.text or "Тестовый",
                department_id=profile.department_id,
                group_id=profile.group_id,
            ),
            db,
            head,
        )
        return f"Создан аккаунт {result.email}"
    student = db.scalar(select(User).where(User.id == student.id).with_for_update())
    student.is_active = command.action == "activate"
    db.commit()
    return f"Аккаунт {student.email}: {'включён' if student.is_active else 'отключён'}"


def topic_command(db: DbSession, command: Command) -> str:
    topic = allow_topic(db.get(Topic, command.primary) if command.primary else None)
    head = head_for(db, topic.department_id)
    if command.action == "topic":
        now = datetime.now(UTC)
        period = db.scalar(
            select(AcademicPeriod)
            .where(
                AcademicPeriod.status == PeriodStatus.OPEN,
                AcademicPeriod.application_opens_at <= now,
                AcademicPeriod.application_closes_at > now,
            )
            .order_by(AcademicPeriod.id.desc())
            .limit(1)
        )
        if period is None:
            raise HTTPException(409, "Нет открытого периода заявок")
        created = create_topic(
            db,
            TopicCreate(
                period_id=period.id,
                supervisor_id=topic.supervisor_id,
                department_id=topic.department_id,
                title=TOPIC_PREFIX + (command.text or "Пробная тема"),
                description="Вымышленные данные для репетиции",
                stages=[
                    TopicStageCreate(title="Проверка материала", due_at=now + timedelta(days=7))
                ],
            ),
            head,
        )
        return f"Опубликована тема {created.id}"
    if command.action == "publish_topic":
        moderate_topic(db, head, topic.id, TopicStatusUpdate(status=TopicStatus.PUBLISHED))
        return f"Тема {topic.id} опубликована"
    if command.action == "archive_topic":
        if not topic.title.startswith(TOPIC_PREFIX):
            raise HTTPException(409, "Архивировать можно темы, созданные панелью")
        moderate_topic(db, head, topic.id, TopicStatusUpdate(status=TopicStatus.ARCHIVED))
        return f"Тема {topic.id} архивирована"
    student = allow_student(db.get(User, command.secondary) if command.secondary else None)
    if command.action == "apply":
        application = create_application(db, student, topic.id, ApplicationCreate())
        return f"Подана заявка {application.id}"
    work = manually_assign(
        db,
        head,
        ManualAssignmentCreate(
            student_id=student.student.id, topic_id=topic.id, comment="Репетиция стенда"
        ),
    )
    return f"Создано закрепление {work.id}"


@router.post("/command", dependencies=[Depends(operator)], response_model=Result)
def run_command(command: Command, db: DbSession) -> Result:
    with command_lock:
        if command.action in {
            "deadline",
            "submit_stage",
            "receive",
            "accept",
            "demo_file",
            "cancel",
        }:
            message = work_command(db, command)
        elif command.action in {"student", "deactivate", "activate"}:
            message = account_command(db, command)
        elif command.action in {"topic", "publish_topic", "archive_topic", "apply", "assign"}:
            message = topic_command(db, command)
        else:
            application = db.get(Application, command.primary) if command.primary else None
            if application is None:
                raise HTTPException(404, "Заявка не найдена")
            allow_student(application.student.user)
            topic = allow_topic(application.topic)
            decision = decide_application(
                db,
                head_for(db, topic.department_id),
                application.id,
                ApplicationDecision(comment=command.text or None),
                approve=command.action == "approve",
            )
            message = f"Заявка {decision.id}: {decision.status}"
        with state_lock:
            target = sessions.get(command.session or "")
            context = f" · {target.role} #{target.user_id}" if target else ""
            changes.append(
                f"{datetime.now(UTC).isoformat(timespec='seconds')}{context} · {message}"
            )
        return Result(message=message)
