"""Shared transaction rules for supervisor decisions and department overrides."""

from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.models import (
    AcademicPeriod,
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Assignment,
    AssignmentStatus,
    Notification,
    Student,
    Teacher,
    Topic,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.services.locking import lock_participants, lock_student_applications, lock_topic


def workflow_now(db: Session) -> datetime:
    """Read wall-clock time, never PostgreSQL's transaction-start timestamp."""
    if db.get_bind().dialect.name == "postgresql":
        return db.scalar(select(func.clock_timestamp()))
    return datetime.now(UTC)


def as_utc(value: datetime) -> datetime:
    """SQLite returns naive timestamps; PostgreSQL timestamps are timezone aware."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def topic_capacity_full_reason(topic: Topic) -> str:
    """Return the appropriate explanation for a full personal or team topic."""
    if topic.max_students == 1:
        return "Тема уже закреплена за другим студентом"
    return "Команда на тему уже собрана"


@dataclass
class WorkflowRows:
    student: Student
    teacher: Teacher | None
    period: AcademicPeriod
    topic: Topic
    applications: list[Application]


def lock_workflow_rows(
    db: Session,
    actor: User,
    student_id: int,
    topic_id: int,
    *,
    application_id: int | None = None,
    include_topic_applications: bool = False,
) -> WorkflowRows:
    """Lock U -> S -> H -> P -> T -> all student's A, sorted within each level.

    Discovery takes no locks. If a relationship changed before its lock, restart
    from U rather than acquire a previously skipped parent after a child.
    """
    for _attempt in range(3):
        student_owner = db.scalar(select(Student.user_id).where(Student.id == student_id))
        if student_owner is None:
            raise HTTPException(status_code=404, detail="Student not found")
        discovered = db.execute(
            select(Topic.supervisor_id, Topic.period_id).where(Topic.id == topic_id)
        ).one_or_none()
        if discovered is None:
            raise HTTPException(status_code=404, detail="Topic not found")
        supervisor_id, period_id = discovered
        actor_teacher_id = db.scalar(select(Teacher.id).where(Teacher.user_id == actor.id))
        teacher_ids = {supervisor_id}
        if actor_teacher_id is not None:
            teacher_ids.add(actor_teacher_id)
        teacher_owners = dict(
            db.execute(select(Teacher.id, Teacher.user_id).where(Teacher.id.in_(teacher_ids))).all()
        )
        related_student_ids = {student_id}
        if include_topic_applications:
            related_student_ids.update(
                db.scalars(
                    select(Application.student_id)
                    .where(
                        Application.topic_id == topic_id,
                        Application.status == ApplicationStatus.PENDING,
                    )
                    .order_by(Application.student_id)
                )
            )
        related_owners = dict(
            db.execute(
                select(Student.id, Student.user_id).where(Student.id.in_(related_student_ids))
            ).all()
        )
        lock_participants(
            db,
            actor,
            student_ids=related_student_ids,
            teacher_ids=teacher_ids,
            user_ids=related_owners.values(),
        )
        student = db.get(Student, student_id)
        locked_students = {
            row.id: row
            for row in db.scalars(
                select(Student)
                .where(Student.id.in_(related_student_ids))
                .order_by(Student.id)
                .execution_options(populate_existing=True)
            )
        }
        teachers = [db.get(Teacher, identity) for identity in sorted(teacher_owners)]
        period = db.scalar(
            select(AcademicPeriod)
            .where(AcademicPeriod.id == period_id)
            .with_for_update(read=True)
            .execution_options(populate_existing=True)
        )
        topic = lock_topic(db, topic_id)
        if (
            topic is None
            or topic.supervisor_id != supervisor_id
            or topic.period_id != period_id
            or student.user_id != student_owner
            or any(
                identity not in locked_students
                or locked_students[identity].user_id != owner_id
                for identity, owner_id in related_owners.items()
            )
            or any(teacher.user_id != teacher_owners[teacher.id] for teacher in teachers)
        ):
            db.rollback()
            continue
        if period is None:
            raise HTTPException(status_code=409, detail="Academic period not found")
        if include_topic_applications:
            current_topic_applicants = set(
                db.scalars(
                    select(Application.student_id)
                    .where(
                        Application.topic_id == topic_id,
                        Application.status == ApplicationStatus.PENDING,
                    )
                    .order_by(Application.student_id)
                )
            )
            if not current_topic_applicants.issubset(related_student_ids):
                db.rollback()
                continue
            application_filter = (
                ((Application.topic_id == topic_id) & (Application.status == ApplicationStatus.PENDING))
                | ((Application.student_id == student_id) & (Application.status == ApplicationStatus.PENDING))
            )
            if application_id is not None:
                application_filter = application_filter | (Application.id == application_id)
            applications = list(
                db.scalars(
                    select(Application)
                    .where(application_filter)
                    .order_by(Application.id)
                    .with_for_update()
                    .execution_options(populate_existing=True)
                )
            )
        else:
            applications = lock_student_applications(
                db, student_id, application_id=application_id
            )
        return WorkflowRows(
            student,
            next((row for row in teachers if row.id == supervisor_id), None),
            period,
            topic,
            applications,
        )
    raise HTTPException(status_code=409, detail="Workflow participants changed; retry command")


def check_workflow_scope(actor: User, topic: Topic) -> None:
    """Authorize a supervisor's own topic or a head's department."""
    if actor.role == UserRole.ADMIN:
        return
    if actor.teacher is None:
        raise HTTPException(status_code=409, detail="Supervisor profile is required")
    if actor.role == UserRole.ZAVKAF and actor.teacher.department_id == topic.department_id:
        return
    if actor.role == UserRole.NAUCHRUK and topic.supervisor_id == actor.teacher.id:
        return
    raise HTTPException(status_code=403, detail="Topic is outside your scope")


def withdraw_other_applications(
    applications: list[Application],
    actor_id: int,
    now: datetime,
    *,
    keep_application_id: int | None = None,
    student_id: int,
) -> None:
    """Withdraw the already locked group; no new locks after the final time check.

    Other pending rows are withdrawn even if overdue: only a separately completed
    expiration command takes precedence over this assignment transition.
    """
    for application in applications:
        if (
            application.id == keep_application_id
            or application.student_id != student_id
            or application.status != ApplicationStatus.PENDING
        ):
            continue
        application.status = ApplicationStatus.WITHDRAWN
        application.cooldown_until = None
        application.decided_at = now
        application.decided_by_user_id = actor_id
        application.decision_comment = "Автоматический отзыв после закрепления другой темы"
        application.history.append(
            ApplicationStatusHistory(
                from_status=ApplicationStatus.PENDING,
                to_status=ApplicationStatus.WITHDRAWN,
                changed_by_user_id=actor_id,
                created_at=now,
                comment=application.decision_comment,
            )
        )


def require_available_supervisor(teacher: Teacher | None) -> Teacher:
    """Reject a missing, inactive or non-supervising identity."""
    if (
        teacher is None
        or not teacher.user.is_active
        or teacher.user.role
        not in (
            UserRole.NAUCHRUK,
            UserRole.ZAVKAF,
        )
    ):
        raise HTTPException(status_code=409, detail="Supervisor is unavailable")
    return teacher


def check_assignment_student(student: Student, topic: Topic) -> None:
    """Only an active student of the topic's department and program may be assigned."""
    if not student.user.is_active or student.user.role != UserRole.STUDENT:
        raise HTTPException(status_code=409, detail="Student is unavailable")
    if student.department_id is None or student.department_id != topic.department_id:
        raise HTTPException(status_code=409, detail="Student and topic departments differ")
    if topic.program_code != student.group.program_code:
        raise HTTPException(status_code=409, detail="Student and topic programs differ")


def check_assignment_availability(db: Session, student_id: int) -> None:
    """Check that the student has no active assignment."""
    if (
        db.scalar(
            select(Assignment.id).where(
                Assignment.student_id == student_id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        is not None
    ):
        raise HTTPException(status_code=409, detail="Student already has an active assignment")


def check_locked_assignment_capacity(
    db: Session,
    rows: WorkflowRows,
    actor: User,
    *,
    increase_limit: bool = False,
) -> Teacher:
    """Validate using already locked parents; never go back from A/T to S/H."""
    teacher = require_available_supervisor(rows.teacher)
    check_assignment_student(rows.student, rows.topic)
    load = (
        db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.supervisor_id == teacher.id, Assignment.status == AssignmentStatus.ACTIVE
            )
        )
        or 0
    )
    if increase_limit:
        if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
            raise HTTPException(status_code=403, detail="Only department heads may raise limits")
        planned_load = (
            db.scalar(
                select(func.coalesce(func.sum(Topic.max_students), 0)).where(
                    Topic.supervisor_id == teacher.id,
                    Topic.status.in_(
                        (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
                    ),
                )
            )
            or 0
        )
        new_limit = max(teacher.max_students, load + 1, planned_load)
        if new_limit > teacher.max_students:
            teacher.max_students = new_limit
            db.add(
                Notification(
                    user_id=teacher.user_id,
                    kind=NotificationKind.SUPERVISOR_LIMIT_CHANGED,
                    title="Изменён лимит нагрузки",
                    body=f"Лимит повышен до {teacher.max_students} студентов.",
                    created_at=workflow_now(db),
                    payload={"max_students": teacher.max_students},
                    is_read=False,
                )
            )
    if load >= teacher.max_students:
        planned_load = (
            db.scalar(
                select(func.coalesce(func.sum(Topic.max_students), 0)).where(
                    Topic.supervisor_id == teacher.id,
                    Topic.status.in_(
                        (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
                    ),
                )
            )
            or 0
        )
        raise HTTPException(
            status_code=409,
            detail={
                "code": "supervisor_limit_reached",
                "current_load": load,
                "max_students": teacher.max_students,
                "planned_load": planned_load,
                "confirmation_required": True,
            },
        )
    topic_load = (
        db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.topic_id == rows.topic.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        or 0
    )
    if topic_load >= rows.topic.max_students:
        raise HTTPException(
            status_code=409, detail=topic_capacity_full_reason(rows.topic)
        )
    check_assignment_availability(db, rows.student.id)
    return teacher


def commit_workflow(db: Session) -> None:
    """Translate uniqueness races into an API conflict and roll back all changes."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Workflow conflicts with existing data"
        ) from None
