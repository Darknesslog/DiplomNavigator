"""Student applications and expiration rules."""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from backend.app import config
from backend.app.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Assignment,
    AssignmentStatus,
    Notification,
    PeriodStatus,
    Student,
    Teacher,
    TeacherStudyGroup,
    Topic,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.application import ApplicationCreate
from backend.app.services.workflow import (
    as_utc,
    check_assignment_availability,
    commit_workflow,
    lock_workflow_rows,
    topic_capacity_full_reason,
    workflow_now,
)


def application_deadline(created_at: datetime) -> datetime:
    """Return the configured decision deadline for an application."""
    created_at = created_at.replace(tzinfo=UTC) if created_at.tzinfo is None else created_at
    return created_at + timedelta(minutes=config.APPLICATION_DECISION_TIMEOUT_MINUTES)


def _expiration_recipients(db: Session, candidates) -> dict[int, set[int]]:
    teacher_rows = list(
        db.execute(
            select(Teacher.id, Teacher.user_id, Teacher.department_id, User.role)
            .join(User, Teacher.user_id == User.id)
            .where(
                Teacher.department_id.in_(
                    {row.department_id for row in candidates if row.department_id is not None}
                ),
                User.role.in_((UserRole.NAUCHRUK, UserRole.ZAVKAF)),
                User.is_active.is_(True),
            )
        )
    )
    teacher_by_id = {row.id: row for row in teacher_rows}
    scopes: dict[int, set[int]] = {}
    for teacher_id, group_id in db.execute(
        select(TeacherStudyGroup.teacher_id, TeacherStudyGroup.study_group_id).where(
            TeacherStudyGroup.teacher_id.in_(teacher_by_id)
        )
    ):
        scopes.setdefault(teacher_id, set()).add(group_id)
    by_department: dict[int, list] = {}
    for teacher in teacher_rows:
        by_department.setdefault(teacher.department_id, []).append(teacher)
    recipients_by_application: dict[int, set[int]] = {}
    for row in candidates:
        owner = teacher_by_id.get(row.supervisor_id)
        department_id = row.department_id or (owner.department_id if owner else None)
        recipients = {row.user_id}
        if owner is not None:
            recipients.add(owner.user_id)
        for teacher in by_department.get(department_id, []):
            if teacher.role == UserRole.ZAVKAF or teacher.role == UserRole.NAUCHRUK and (
                teacher.id == row.supervisor_id
                or not scopes.get(teacher.id)
                or row.group_id in scopes[teacher.id]
            ):
                recipients.add(teacher.user_id)
        recipients_by_application[row.id] = recipients
    return recipients_by_application


def expire_locked_application(
    db: Session,
    application: Application,
    now: datetime,
    recipient_user_ids: set[int] | None = None,
) -> bool:
    """Transition one locked pending row and enqueue its events; caller owns commit."""
    if (
        application.status != ApplicationStatus.PENDING
        or application.expires_at is None
        or as_utc(application.expires_at) > now
    ):
        return False
    application.status = ApplicationStatus.EXPIRED
    application.decided_at = now
    application.decided_by_user_id = None
    application.cooldown_until = None
    application.decision_comment = "Application expired before supervisor decision"
    application.history.append(
        ApplicationStatusHistory(
            from_status=ApplicationStatus.PENDING,
            to_status=ApplicationStatus.EXPIRED,
            changed_by_user_id=None,
            comment=application.decision_comment,
            created_at=now,
        )
    )
    db.add(
        Notification(
            user_id=application.student.user_id,
            kind=NotificationKind.APPLICATION_EXPIRED,
            title="Срок рассмотрения заявки истёк",
            body=application.decision_comment,
            created_at=now,
            payload={"application_id": application.id, "topic_id": application.topic_id},
            is_read=False,
        )
    )
    if recipient_user_ids is None:
        candidate = db.execute(
            select(Application.id, Student.user_id, Student.group_id,
                   Topic.department_id, Topic.supervisor_id)
            .join(Student, Application.student_id == Student.id)
            .join(Topic, Application.topic_id == Topic.id)
            .where(Application.id == application.id)
        ).one()
        recipient_user_ids = _expiration_recipients(db, [candidate])[application.id]
    for user_id in sorted(recipient_user_ids - {application.student.user_id}):
        db.add(
            Notification(
                user_id=user_id,
                kind=NotificationKind.APPLICATION_EXPIRED,
                title="Просрочена заявка на тему",
                body="Заявка студента не рассмотрена до установленного срока.",
                created_at=now,
                payload={"application_id": application.id, "topic_id": application.topic_id},
                is_read=False,
            )
        )
    return True


def expire_overdue_applications(db: Session, now: datetime | None = None) -> int:
    """Explicit maintenance transaction: sorted U -> S -> A, never lock/change T.

    Caller supplies a fresh session and commits even a zero-result batch to release
    parent locks. SKIP LOCKED at each level lets concurrent workers make progress.
    An explicit now is reserved for deterministic maintenance/tests.
    """
    candidates = list(
        db.execute(
            select(
                Application.id,
                Application.student_id,
                Student.user_id,
                Student.group_id,
                Topic.department_id,
                Topic.supervisor_id,
            )
            .join(Student, Application.student_id == Student.id)
            .join(Topic, Application.topic_id == Topic.id)
            .where(
                Application.status == ApplicationStatus.PENDING,
                Application.expires_at <= (now or workflow_now(db)),
            )
            .order_by(Application.id)
        )
    )
    if not candidates:
        return 0
    recipients_by_application = _expiration_recipients(db, candidates)
    locked_user_ids = set(
        db.scalars(
            select(User.id)
            .where(
                User.id.in_(
                    {
                        user_id
                        for recipients in recipients_by_application.values()
                        for user_id in recipients
                    }
                )
            )
            .order_by(User.id)
            .with_for_update(read=True, skip_locked=True)
        )
    )
    eligible = [
        row
        for row in candidates
        if recipients_by_application[row.id].issubset(locked_user_ids)
    ]
    students = list(
        db.scalars(
            select(Student)
            .where(
                Student.id.in_({row.student_id for row in eligible}),
                Student.user_id.in_(locked_user_ids),
            )
            .order_by(Student.id)
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        )
    )
    student_ids = {row.id for row in students}
    applications = list(
        db.scalars(
            select(Application)
            .where(
                Application.id.in_({row.id for row in eligible}),
                Application.student_id.in_(student_ids),
            )
            .order_by(Application.id)
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        )
    )
    final_now = as_utc(now) if now is not None else workflow_now(db)
    count = sum(
        expire_locked_application(
            db,
            row,
            final_now,
            recipients_by_application[row.id] - {row.student.user_id},
        )
        for row in applications
    )
    if count:
        db.flush()
    return count


def check_application_reservation(
    db: Session, student_id: int, topic_id: int, now: datetime
) -> None:
    """Validate pair uniqueness, cooldown and the topic reservation in that order."""
    if db.scalar(
        select(Application.id).where(
            Application.student_id == student_id,
            Application.topic_id == topic_id,
            Application.status.in_((ApplicationStatus.PENDING, ApplicationStatus.APPROVED)),
        )
    ):
        raise HTTPException(status_code=409, detail="Student already has an active application")
    if db.scalar(
        select(Application.id).where(
            Application.student_id == student_id,
            Application.topic_id == topic_id,
            Application.cooldown_until.is_not(None),
            Application.cooldown_until > now,
        )
    ):
        raise HTTPException(status_code=409, detail="Topic is temporarily unavailable for student")


def reject_full_topic_applications(
    db: Session,
    applications: list[Application],
    topic: Topic,
    actor_id: int,
    now: datetime,
) -> None:
    """Reject the remaining locked applications once a topic reaches capacity."""
    reason = topic_capacity_full_reason(topic)
    for application in applications:
        if application.topic_id != topic.id or application.status != ApplicationStatus.PENDING:
            continue
        application.status = ApplicationStatus.REJECTED
        application.decided_by_user_id = actor_id
        application.decided_at = now
        application.cooldown_until = None
        application.decision_comment = reason
        application.history.append(
            ApplicationStatusHistory(
                from_status=ApplicationStatus.PENDING,
                to_status=ApplicationStatus.REJECTED,
                changed_by_user_id=actor_id,
                comment=reason,
                created_at=now,
            )
        )
        db.add(
            Notification(
                user_id=application.student.user_id,
                kind=NotificationKind.APPLICATION_REJECTED,
                title=reason,
                body=reason,
                created_at=now,
                payload={"application_id": application.id, "topic_id": topic.id},
                is_read=False,
            )
        )
def create_application(
    db: Session, actor: User, topic_id: int, data: ApplicationCreate
) -> Application:
    """Create one pending application for the authenticated student."""
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    rows = lock_workflow_rows(db, actor, actor.student.id, topic_id)
    student, topic, period = rows.student, rows.topic, rows.period
    if actor.role != UserRole.STUDENT:
        raise HTTPException(status_code=403, detail="Student role is required")
    if topic.status != TopicStatus.PUBLISHED:
        raise HTTPException(status_code=409, detail="Only published topics are available")
    if topic.department_id != student.department_id:
        raise HTTPException(status_code=403, detail="Topic is outside student's department")
    if topic.program_code != student.group.program_code:
        raise HTTPException(status_code=403, detail="Topic is outside student's program")
    now = workflow_now(db)
    if (
        period.status != PeriodStatus.OPEN
        or now < as_utc(period.application_opens_at)
        or now >= as_utc(period.application_closes_at)
    ):
        raise HTTPException(status_code=403, detail="Период подачи заявок закрыт")
    check_application_reservation(db, student.id, topic.id, now)
    check_assignment_availability(db, student.id)
    active_assignments = (
        db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.topic_id == topic.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        or 0
    )
    if active_assignments >= topic.max_students:
        raise HTTPException(status_code=409, detail=topic_capacity_full_reason(topic))
    application = Application(
        student_id=student.id,
        topic_id=topic.id,
        status=ApplicationStatus.PENDING,
        motivation=data.motivation,
        expires_at=application_deadline(now),
    )
    application.history.append(
        ApplicationStatusHistory(
            from_status=None,
            to_status=ApplicationStatus.PENDING,
            changed_by_user_id=actor.id,
            comment=application.decision_comment,
            created_at=now,
        )
    )
    db.add(application)
    commit_workflow(db)
    db.refresh(application)
    return application


def student_topic_query(actor: User) -> Select[tuple[Topic]]:
    """Return published topics not blocked by this student's cooldown."""
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    now = datetime.now(UTC)
    blocked_topics = select(Application.topic_id).where(
        Application.student_id == actor.student.id,
        Application.cooldown_until.is_not(None),
        Application.cooldown_until > now,
    )
    return select(Topic).where(
        Topic.status == TopicStatus.PUBLISHED,
        Topic.department_id == actor.student.department_id,
        Topic.program_code == actor.student.group.program_code,
        ~Topic.id.in_(blocked_topics),
    )
