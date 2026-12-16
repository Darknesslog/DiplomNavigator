"""Operator controls for the isolated synthetic rehearsal database."""

import os
from collections import deque
from datetime import UTC, datetime, timedelta
from io import BytesIO
from secrets import compare_digest, token_hex
from threading import Lock
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request, UploadFile
from pydantic import AwareDatetime, BaseModel, Field, SecretStr
from sqlalchemy import select, text
from sqlalchemy.engine import make_url

from backend.app.api.work_files import upload_file
from backend.app.config import DATABASE_URL, ENVIRONMENT
from backend.app.dependencies import CurrentUser, DbSession
from backend.app.models import (
    AcademicPeriod,
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Assignment,
    AssignmentStage,
    AssignmentStageProgress,
    AssignmentStatus,
    PeriodStatus,
    Student,
    Topic,
    TopicStage,
    TopicStageHistory,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.accounts import StudentCreate
from backend.app.schemas.application import ApplicationCreate
from backend.app.schemas.management import ManualAssignmentCreate
from backend.app.schemas.stages import TopicStageCreate
from backend.app.schemas.supervisor import ApplicationDecision, AssignmentProgressUpdate
from backend.app.schemas.topic import TopicCreate, TopicStatusUpdate
from backend.app.security import hash_password
from backend.app.services.account_management import create_student
from backend.app.services.application import create_application, expire_locked_application
from backend.app.services.lifecycle_guards import check_topic_closure
from backend.app.services.management import cancel_assignment, manually_assign
from backend.app.services.notifications import record_notification
from backend.app.services.progress import (
    locked_assignment,
    record_progress_change,
    revoke_admission,
    update_assignment_progress,
)
from backend.app.services.stages import (
    accept_assignment_stage,
    archive_topic_stage,
    change_individual_deadline,
    receive_submission,
    submit_assignment_stage,
)
from backend.app.services.stand_sql import SelectInput, SelectResult, execute_select
from backend.app.services.supervisor import decide_application
from backend.app.services.topic import create_topic, lock_topic_lifecycle_rows, moderate_topic
from backend.app.services.workflow import (
    check_assignment_availability,
    check_locked_assignment_capacity,
    commit_workflow,
    lock_workflow_rows,
    workflow_now,
)

router = APIRouter(prefix="/stand", tags=["Rehearsal stand"])
operator_key = os.getenv("STAND_OPERATOR_KEY", "")


def rehearsal_enabled(environment: str, key: str, database_url: str) -> bool:
    """Enable operator controls only for a keyed rehearsal DB on a local Docker host."""
    address = make_url(database_url)
    return (
        environment == "rehearsal"
        and len(key) >= 14
        and address.get_backend_name() == "postgresql"
        and address.host in {"127.0.0.1", "localhost", "db"}
        and address.database in {"dn_candidate", "dn_rehearsal_a", "dn_rehearsal_b"}
    )


enabled = rehearsal_enabled(ENVIRONMENT, operator_key, DATABASE_URL)
TOPIC_PREFIX = "[Стенд] "
DEMO_FILE = "demo-note.txt"


def operator(key: Annotated[str, Header(alias="X-Stand-Key")] = "") -> None:
    if not compare_digest(key.encode(), operator_key.encode()):
        raise HTTPException(403, "Требуется ключ организатора")


def fixture_user(user: User) -> bool:
    return user.email.endswith("@example.com")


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
    state: str = ""
    due_at: datetime | None = None
    stages: list["Row"] = Field(default_factory=list)


class LogEntry(BaseModel):
    id: int
    time: datetime
    category: Literal["request", "organizer", "error"]
    message: str


class Result(BaseModel):
    message: str


class AccountRow(BaseModel):
    id: int
    email: str
    role: UserRole
    is_active: bool


class Overview(BaseModel):
    accounts: list[AccountRow]
    sessions: list[SessionInfo]
    works: list[Row]
    topics: list[Row]
    students: list[Row]
    applications: list[Row]
    changes: list[LogEntry]


class Command(BaseModel):
    action: Literal[
        "deadline",
        "submit_stage",
        "receive",
        "accept",
        "reopen_stage",
        "reset_receipt",
        "archive_stage",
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
        "topic_state",
        "application_state",
        "assignment_state",
        "work_progress",
    ]
    primary: int | None = Field(default=None, gt=0)
    secondary: int | None = Field(default=None, gt=0)
    text: str = Field(default="", max_length=180)
    state: str = Field(default="", max_length=32)
    percent: int = Field(default=0, ge=0, le=100)
    due_at: AwareDatetime | None = None
    session: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")


sessions: dict[str, SessionInfo] = {}
changes: deque[LogEntry] = deque(maxlen=500)
state_lock = Lock()
command_lock = Lock()


def add_log(category: Literal["request", "organizer", "error"], message: str) -> None:
    with state_lock:
        entry_id = changes[-1].id + 1 if changes else 1
        changes.append(
            LogEntry(id=entry_id, time=datetime.now(UTC), category=category, message=message)
        )


async def log_request(request: Request, call_next):
    response = await call_next(request)
    route = getattr(request.scope.get("route"), "path", "")
    if route and request.method != "OPTIONS" and not route.startswith("/stand/"):
        for name, value in request.path_params.items():
            if isinstance(value, int) or (
                isinstance(value, str) and value.isascii() and value.isdecimal()
            ):
                route = route.replace("{" + name + "}", str(value))
        actor = getattr(request.state, "stand_actor", "")
        code = response.status_code
        add_log("error" if code >= 400 else "request", f"{actor}{request.method} {route} · {code}")
    return response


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
        accounts=[AccountRow.model_validate(u, from_attributes=True) for u in fixtures],
        changes=history[::-1],
        students=[
            Row(id=u.id, label=u.email, state="active" if u.is_active else "inactive")
            for u in fixtures
            if u.role == UserRole.STUDENT
        ],
        topics=[
            Row(id=t.id, label=t.title, state=t.status)
            for t in db.scalars(select(Topic).order_by(Topic.id.desc()).limit(100))
            if fixture_user(t.supervisor.user)
        ],
        works=[
            Row(
                id=w.id,
                label=f"{w.topic.title} · {w.student.user.email}",
                state=f"{w.status} · {w.current_stage}",
                stages=[
                    Row(
                        id=p.topic_stage_id,
                        label=p.title,
                        state=(
                            "archived"
                            if not p.is_included
                            else "accepted"
                            if p.completed_at
                            else "received"
                            if p.submissions and p.submissions[-1].received_at
                            else "submitted"
                            if p.submissions
                            else "awaiting_submission"
                        ),
                        due_at=p.due_at,
                    )
                    for p in w.stage_progress
                ],
            )
            for w in db.scalars(select(Assignment).order_by(Assignment.id.desc()).limit(100))
            if fixture_user(w.student.user) and fixture_user(w.supervisor.user)
        ],
        applications=[
            Row(id=a.id, label=f"{a.topic.title} · {a.student.user.email}", state=a.status)
            for a in db.scalars(select(Application).order_by(Application.id.desc()).limit(100))
            if fixture_user(a.student.user) and fixture_user(a.topic.supervisor.user)
        ],
    )


# Each statement projects public fixture fields and is bounded server-side.
DIAGNOSTICS = {
    "accounts": (
        "SELECT id, email, role, is_active FROM users "
        "WHERE email LIKE '%@example.com' ORDER BY id LIMIT 100"
    ),
    "topics": (
        "SELECT topics.id, topics.title, topics.status FROM topics "
        "JOIN teachers ON teachers.id = topics.supervisor_id "
        "JOIN users ON users.id = teachers.user_id "
        "WHERE users.email LIKE '%@example.com' ORDER BY topics.id DESC LIMIT 100"
    ),
    "assignments": (
        "SELECT assignments.id, assignments.status, assignments.current_stage, "
        "assignments.progress_percent FROM assignments "
        "JOIN students ON students.id = assignments.student_id "
        "JOIN users ON users.id = students.user_id "
        "WHERE users.email LIKE '%@example.com' ORDER BY assignments.id DESC LIMIT 100"
    ),
}


class DiagnosticResult(BaseModel):
    sql: str
    rows: list[dict[str, int | str | bool | None]]


class Notice(BaseModel):
    user_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=120, pattern=r"\S")
    body: str = Field(default="", max_length=1000)


@router.get("/diagnostics", dependencies=[Depends(operator)], response_model=dict[str, str])
def diagnostic_catalog() -> dict[str, str]:
    return DIAGNOSTICS


@router.post(
    "/diagnostics/{query}", dependencies=[Depends(operator)], response_model=DiagnosticResult
)
def diagnostic_query(query: Literal["accounts", "topics", "assignments"], db: DbSession):
    statement = DIAGNOSTICS[query]
    records = [dict(row) for row in db.execute(text(statement)).mappings()]
    add_log("organizer", f"SQL {query} · {len(records)} rows")
    return DiagnosticResult(sql=statement, rows=records)


@router.post("/select", dependencies=[Depends(operator)], response_model=SelectResult)
def select_for_rehearsal(data: SelectInput) -> SelectResult:
    try:
        result = execute_select(data.sql)
    except HTTPException as error:
        add_log("error", f"Custom SELECT · {error.status_code}")
        raise
    add_log("organizer", f"Custom SELECT · {len(result.rows)} rows")
    return result


@router.post("/notifications", dependencies=[Depends(operator)], response_model=Result)
def send_notice(data: Notice, db: DbSession) -> Result:
    recipient = db.get(User, data.user_id)
    if recipient is None or not fixture_user(recipient) or not recipient.is_active:
        raise HTTPException(404, "Активный тестовый пользователь не найден")
    record_notification(
        db,
        user_id=recipient.id,
        kind=NotificationKind.STAND_NOTICE,
        title=data.title.strip(),
        body=data.body.strip() or None,
        payload={"source": "stand"},
        created_at=datetime.now(UTC),
    )
    db.commit()
    add_log("organizer", f"Notification sent to {recipient.role} #{recipient.id}")
    return Result(message="Уведомление отправлено")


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
    if command.action == "archive_stage":
        archive_topic_stage(db, teacher, work.topic_id, stage.topic_stage_id)
        return f"Этап #{stage.topic_stage_id} архивирован в плане темы"
    if command.action in {"reopen_stage", "reset_receipt"}:
        return reset_stage(db, work, stage.topic_stage_id, command.action)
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


def reset_stage(db: DbSession, work: Assignment, stage_id: int, action: str) -> str:
    actor = work.supervisor.user
    work = locked_assignment(db, work.id, actor)
    stage = db.scalar(
        select(AssignmentStageProgress)
        .where(
            AssignmentStageProgress.assignment_id == work.id,
            AssignmentStageProgress.topic_stage_id == stage_id,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if work.status != AssignmentStatus.ACTIVE or stage is None or not stage.is_included:
        raise HTTPException(409, "Нужен действующий этап активного закрепления")
    if action == "reopen_stage":
        if stage.completed_at is None:
            raise HTTPException(409, "Этап ещё не принят")
        previous = {"completed_at": stage.completed_at.isoformat()}
        after = {"completed_at": None}
        stage.completed_at = None
        stage.completed_by_user_id = None
        stage.completion_comment = None
    else:
        if (
            stage.completed_at is not None
            or not stage.submissions
            or stage.submissions[-1].received_at is None
        ):
            raise HTTPException(409, "Нужна полученная и ещё не принятая отправка")
        submission = stage.submissions[-1]
        previous = {
            "received_at": submission.received_at.isoformat(),
            "submission_id": submission.id,
        }
        after = {"received_at": None, "submission_id": submission.id}
        submission.received_at = None
        submission.received_by_user_id = None
    stage.topic_stage.history.append(
        TopicStageHistory(
            action="updated",
            changed_by_user_id=actor.id,
            before_data={"assignment_id": work.id, **previous},
            after_data={"assignment_id": work.id, **after},
        )
    )
    commit_workflow(db)
    message = "возвращён на проверку" if action == "reopen_stage" else "подтверждение снято"
    return f"Работа #{work.id}, этап #{stage_id} · {message}"


def account_command(db: DbSession, command: Command) -> str:
    student = allow_student(db.get(User, command.primary) if command.primary else None)
    if command.action == "student":
        profile = student.student
        head = head_for(db, profile.department_id)
        email = f"stand.{token_hex(5)}@example.com"
        password = os.getenv("STAND_ACCOUNT_PASSWORD") or os.getenv("SEED_PASSWORD", "")
        if len(password) < 10:
            raise HTTPException(409, "Задайте пароль тестовых аккаунтов")
        result = create_student(
            StudentCreate(
                email=email,
                password=password.ljust(12, "!"),
                first_name="Студент",
                last_name=command.text or "Тестовый",
                department_id=profile.department_id,
                group_id=profile.group_id,
            ).model_copy(update={"password": SecretStr(password)}),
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
    if command.action == "topic_state":
        return topic_state(db, topic, head, command)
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


def enum_value(enum_type, value):
    try:
        return enum_type(value)
    except ValueError:
        raise HTTPException(422, "Неизвестное состояние") from None


def topic_state(db: DbSession, topic: Topic, head: User, command: Command) -> str:
    target = enum_value(TopicStatus, command.state)
    topic = lock_topic_lifecycle_rows(db, head, topic.id)
    previous = topic.status
    if target == previous:
        return f"Тема #{topic.id} уже в состоянии {target}"
    if target == TopicStatus.DRAFT or previous == TopicStatus.ARCHIVED:
        if not topic.title.startswith(TOPIC_PREFIX):
            raise HTTPException(409, "Сброс темы доступен для записей, созданных панелью")
        check_topic_closure(db, topic.id)
        topic.status = TopicStatus.DRAFT
        topic.last_moderation_comment = None
        topic.published_at = None
        topic.archived_at = None
        topic.archive_reason = None
    if target != TopicStatus.DRAFT:
        db.flush()
        moderate_topic(
            db,
            head,
            topic.id,
            TopicStatusUpdate(status=target, comment=command.text or "Репетиция стенда"),
        )
    else:
        commit_workflow(db)
    return f"Тема #{topic.id} · {previous} → {target}"


def application_state(db: DbSession, command: Command) -> str:
    app = db.get(Application, command.primary) if command.primary else None
    if app is None:
        raise HTTPException(404, "Заявка не найдена")
    allow_student(app.student.user)
    topic = allow_topic(app.topic)
    head = head_for(db, topic.department_id)
    rows = lock_workflow_rows(db, head, app.student_id, topic.id, application_id=app.id)
    application = next((row for row in rows.applications if row.id == app.id), None)
    if application is None:
        raise HTTPException(409, "Заявка изменилась. Обновите список")
    app = application
    previous = app.status
    target = enum_value(ApplicationStatus, command.state)
    if target == previous:
        return f"Заявка #{app.id} уже в состоянии {target}"
    if target in (ApplicationStatus.APPROVED, ApplicationStatus.REJECTED):
        app = decide_application(
            db,
            head,
            app.id,
            ApplicationDecision(comment=command.text or "Репетиция стенда"),
            approve=target == ApplicationStatus.APPROVED,
        )
        return f"Заявка #{app.id} · {previous} → {app.status}"
    if previous == ApplicationStatus.APPROVED and db.scalar(
        select(Assignment.id).where(
            Assignment.student_id == app.student_id,
            Assignment.topic_id == app.topic_id,
            Assignment.status == AssignmentStatus.ACTIVE,
        )
    ):
        raise HTTPException(409, "Сначала отмените активное закрепление по этой заявке")
    now = workflow_now(db)
    if target == ApplicationStatus.EXPIRED:
        if previous != ApplicationStatus.PENDING:
            raise HTTPException(409, "Сначала верните заявку на рассмотрение")
        app.expires_at = now
        expire_locked_application(db, app, now)
    else:
        if target == ApplicationStatus.PENDING:
            if topic.status != TopicStatus.PUBLISHED:
                raise HTTPException(409, "Тема должна быть опубликована")
            check_assignment_availability(db, app.student_id)
        app.status = target
        app.cooldown_until = None
        app.expires_at = now + timedelta(hours=1) if target == ApplicationStatus.PENDING else None
        app.decided_at = None if target == ApplicationStatus.PENDING else now
        app.decided_by_user_id = None if target == ApplicationStatus.PENDING else head.id
        app.decision_comment = (
            None if target == ApplicationStatus.PENDING else command.text or "Репетиция стенда"
        )
        app.history.append(
            ApplicationStatusHistory(
                from_status=previous,
                to_status=target,
                changed_by_user_id=head.id,
                comment="Перевод заявки из панели стенда",
                created_at=now,
            )
        )
    commit_workflow(db)
    return f"Заявка #{app.id} · {previous} → {target}"


def assignment_state(db: DbSession, command: Command) -> str:
    work = db.get(Assignment, command.primary) if command.primary else None
    if work is None or not fixture_user(work.supervisor.user):
        raise HTTPException(404, "Тестовое закрепление не найдено")
    allow_student(work.student.user)
    topic = allow_topic(work.topic)
    head = head_for(db, topic.department_id)
    if command.action == "work_progress":
        target_stage = enum_value(AssignmentStage, command.state)
        previous = work.current_stage
        if (
            previous == AssignmentStage.ADMITTED_TO_DEFENSE
            and target_stage == AssignmentStage.UNDER_REVIEW
        ):
            revoke_admission(db, head, work.id, command.text or "Репетиция стенда")
        else:
            update_assignment_progress(
                db,
                work.supervisor.user,
                work.id,
                AssignmentProgressUpdate(
                    current_stage=target_stage,
                    progress_percent=command.percent,
                    comment=command.text or "Репетиция стенда",
                ),
            )
        return f"Работа #{work.id} · {previous} → {target_stage} · {work.progress_percent}%"
    target = enum_value(AssignmentStatus, command.state)
    previous = work.status
    if target == previous:
        return f"Закрепление #{work.id} уже в состоянии {target}"
    if target == AssignmentStatus.CANCELLED:
        cancel_assignment(db, head, work.id, command.text or "Репетиция стенда")
    elif target == AssignmentStatus.COMPLETED:
        update_assignment_progress(
            db,
            work.supervisor.user,
            work.id,
            AssignmentProgressUpdate(current_stage=AssignmentStage.DEFENDED, progress_percent=100),
        )
    else:
        rows = lock_workflow_rows(db, head, work.student_id, topic.id)
        work = db.scalar(
            select(Assignment)
            .where(Assignment.id == work.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if work.status != previous:
            raise HTTPException(409, "Закрепление уже изменено. Обновите список")
        topic = rows.topic
        if topic.status != TopicStatus.PUBLISHED or work.supervisor_id != topic.supervisor_id:
            raise HTTPException(409, "Для восстановления опубликуйте тему с тем же руководителем")
        check_assignment_availability(db, work.student_id)
        check_locked_assignment_capacity(db, rows, head)
        work.status = target
        work.cancel_reason = None
        record_progress_change(
            work,
            head.id,
            workflow_now(db),
            AssignmentStage.IN_PROGRESS,
            0,
            "Восстановление закрепления на стенде",
        )
        commit_workflow(db)
    return f"Закрепление #{work.id} · {previous} → {target}"


def execute_command(command: Command, db: DbSession) -> str:
    if command.action == "application_state":
        return application_state(db, command)
    if command.action in {"assignment_state", "work_progress"}:
        return assignment_state(db, command)
    if command.action in {
        "deadline",
        "submit_stage",
        "receive",
        "accept",
        "demo_file",
        "cancel",
        "reopen_stage",
        "reset_receipt",
        "archive_stage",
    }:
        return work_command(db, command)
    if command.action in {"student", "deactivate", "activate"}:
        return account_command(db, command)
    if command.action in {
        "topic",
        "topic_state",
        "publish_topic",
        "archive_topic",
        "apply",
        "assign",
    }:
        return topic_command(db, command)
    target = (
        ApplicationStatus.APPROVED if command.action == "approve" else ApplicationStatus.REJECTED
    )
    return application_state(db, command.model_copy(update={"state": target}))


class StageScenarioInput(BaseModel):
    template_id: int = Field(gt=0)


class StageScenario(BaseModel):
    student_email: str
    assignment_id: int
    title: str


@router.post(
    "/scenarios/stage-review", dependencies=[Depends(operator)], response_model=StageScenario
)
def prepare_stage_review(data: StageScenarioInput, db: DbSession) -> StageScenario:
    """Create a fresh participant, topic and stage as one rehearsal fixture."""
    with command_lock:
        template = db.get(Assignment, data.template_id)
        if template is None or not fixture_user(template.supervisor.user):
            raise HTTPException(404, "Тестовое закрепление-шаблон не найдено")
        reference = allow_student(template.student.user)
        source_topic = allow_topic(template.topic)
        head = head_for(db, source_topic.department_id)
        password = os.getenv("STAND_ACCOUNT_PASSWORD") or os.getenv("SEED_PASSWORD", "")
        if len(password) < 10:
            raise HTTPException(409, "Не настроен пароль тестовых аккаунтов")

        suffix = token_hex(4)
        now = workflow_now(db)
        student = Student(
            user=User(
                email=f"stand.{suffix}@example.com",
                first_name="Участник",
                last_name=f"Репетиция {suffix}",
                role=UserRole.STUDENT,
                password_hash=hash_password(password),
            ),
            department_id=reference.student.department_id,
            group_id=reference.student.group_id,
        )
        topic = Topic(
            title=f"{TOPIC_PREFIX}Приёмка этапа {suffix}",
            description="Изолированный сценарий проверки материала",
            supervisor_id=source_topic.supervisor_id,
            department_id=source_topic.department_id,
            period_id=source_topic.period_id,
            program_code=source_topic.program_code,
            created_by_user_id=head.id,
            status=TopicStatus.PUBLISHED,
            published_at=now,
            max_students=1,
            stages=[
                TopicStage(
                    title="Проверка материалов",
                    position=0,
                    due_at=now + timedelta(days=3),
                    created_by_user_id=head.id,
                )
            ],
        )
        db.add_all([student, topic])
        db.flush()
        work = manually_assign(
            db,
            head,
            ManualAssignmentCreate(
                student_id=student.id,
                topic_id=topic.id,
                comment="Сценарий приёмки этапа",
            ),
        )
        add_log(
            "organizer", f"Создан сценарий приёмки этапа · работа #{work.id} · {student.user.email}"
        )
        return StageScenario(
            student_email=student.user.email, assignment_id=work.id, title=topic.title
        )


@router.post("/command", dependencies=[Depends(operator)], response_model=Result)
def run_command(command: Command, db: DbSession) -> Result:
    with command_lock:
        with state_lock:
            target = sessions.get(command.session or "")
        context = f" · {target.role} #{target.user_id}" if target else ""
        try:
            message = execute_command(command, db)
        except HTTPException as error:
            add_log(
                "error",
                f"{command.action} #{command.primary}{context} · {error.status_code} · {error.detail}",
            )
            raise
        add_log("organizer", f"{message}{context}")
        return Result(message=message)
