"""Authorization and persistence helpers for graduation-work topics."""

from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from backend.app.models import (
    AcademicPeriod,
    AcademicProgram,
    Application,
    ApplicationStatus,
    Assignment,
    AssignmentStatus,
    Notification,
    Student,
    Teacher,
    TeacherProgram,
    Topic,
    TopicArchiveReason,
    TopicSource,
    TopicStage,
    TopicStageHistory,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.topic import (
    TopicCapacityUpdate,
    TopicCreate,
    TopicStatusUpdate,
    TopicUpdate,
)
from backend.app.services.accounts import department_id, require_department
from backend.app.services.application import (
    reject_full_topic_applications,
    student_topic_query,
)
from backend.app.services.lifecycle_guards import check_topic_closure
from backend.app.services.locking import lock_participants, lock_topic


def require_period(db: Session, period_id: int) -> AcademicPeriod:
    """Load the period referenced by a topic."""
    period = db.get(AcademicPeriod, period_id)
    if period is None:
        raise HTTPException(status_code=404, detail="Academic period not found")
    return period


def require_teacher(db: Session, teacher_id: int) -> Teacher:
    """Load a supervisor profile."""
    teacher = db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(status_code=404, detail="Supervisor not found")
    return teacher


def lock_topic_lifecycle_rows(db: Session, actor: User, topic_id: int) -> Topic:
    """Lock owner and period before the topic, then verify the discovered parents."""
    reference = db.execute(
        select(Topic.supervisor_id, Topic.period_id).where(Topic.id == topic_id)
    ).one_or_none()
    if reference is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    supervisor_id, period_id = reference
    lock_participants(db, actor, teacher_ids=[supervisor_id])
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=409, detail="Academic period not found")
    topic = lock_topic(db, topic_id)
    if topic.supervisor_id != supervisor_id or topic.period_id != period_id:
        raise HTTPException(status_code=409, detail="Topic changed; retry request")
    return topic


def check_topic_scope(actor: User, topic: Topic) -> None:
    """Ensure an actor can see or moderate a topic."""
    if actor.role == UserRole.ADMIN:
        return
    own_department = department_id(actor)
    if own_department is None or topic.department_id != own_department:
        raise HTTPException(status_code=403, detail="Topic is outside your department")
    if actor.role == UserRole.NAUCHRUK and topic.supervisor.user_id != actor.id:
        raise HTTPException(status_code=403, detail="Topic belongs to another supervisor")


def topic_supervisor_id(actor: User, data: TopicCreate) -> int:
    """Resolve the proposed owner and enforce supervisor source/ownership rules."""
    supervisor_id = data.supervisor_id
    if actor.role == UserRole.NAUCHRUK:
        if actor.teacher is None:
            raise HTTPException(status_code=409, detail="Supervisor profile is required")
        if supervisor_id is not None and supervisor_id != actor.teacher.id:
            raise HTTPException(
                status_code=403, detail="Cannot create a topic for another supervisor"
            )
        supervisor_id = actor.teacher.id
    elif supervisor_id is None:
        raise HTTPException(status_code=422, detail="supervisor_id is required")
    if actor.role == UserRole.NAUCHRUK and data.source != TopicSource.TEACHER:
        raise HTTPException(status_code=403, detail="Supervisors may create only their own topics")

    return supervisor_id


def check_proposing_student(db: Session, student_id: int | None, topic_department_id: int) -> None:
    """Validate the optional student proposal without coupling it to topic construction."""
    if student_id is not None:
        student = db.get(Student, student_id)
        if student is None:
            raise HTTPException(status_code=404, detail="Proposing student not found")
        if student.department_id != topic_department_id:
            raise HTTPException(
                status_code=409, detail="Proposing student is outside the topic department"
            )


def notify_department_heads_about_overload(
    db: Session, supervisor: Teacher, planned_load: int, now: datetime
) -> None:
    """Notify active heads when a supervisor's topic plan exceeds the configured limit."""
    if planned_load <= supervisor.max_students:
        return
    head_ids = db.scalars(
        select(Teacher.user_id)
        .join(Teacher.user)
        .where(
            Teacher.department_id == supervisor.department_id,
            User.role == UserRole.ZAVKAF,
            User.is_active.is_(True),
        )
    )
    for user_id in head_ids:
        db.add(
            Notification(
                user_id=user_id,
                kind=NotificationKind.SUPERVISOR_LOAD_WARNING,
                title="Плановая нагрузка выше лимита",
                body="Плановая вместимость тем научного руководителя превышает его лимит.",
                created_at=now,
                payload={
                    "supervisor_id": supervisor.id,
                    "planned_load": planned_load,
                    "max_students": supervisor.max_students,
                },
                is_read=False,
            )
        )


def create_topic(db: Session, data: TopicCreate, actor: User) -> Topic:
    """Validate a proposal and apply the agreed topic publication rule."""
    require_period(db, data.period_id)

    supervisor_id = topic_supervisor_id(actor, data)
    lock_participants(
        db,
        actor,
        student_ids=[data.proposed_by_student_id] if data.proposed_by_student_id else [],
        teacher_ids=[supervisor_id],
    )
    supervisor = require_teacher(db, supervisor_id)
    topic_department_id = data.department_id or supervisor.department_id
    if topic_department_id != supervisor.department_id:
        raise HTTPException(status_code=409, detail="Supervisor and topic departments must match")
    if actor.role == UserRole.ZAVKAF and topic_department_id != department_id(actor):
        raise HTTPException(status_code=403, detail="Topic is outside your department")
    require_department(db, topic_department_id)
    check_proposing_student(db, data.proposed_by_student_id, topic_department_id)
    if data.program_code is not None:
        program = db.get(AcademicProgram, data.program_code)
        if program is None or program.department_id != topic_department_id:
            raise HTTPException(status_code=422, detail="Программа не относится к кафедре темы")
        if db.get(TeacherProgram, (supervisor.id, program.code)) is None:
            raise HTTPException(status_code=422, detail="Руководитель не ведёт эту программу")
    if data.increase_supervisor_limit and actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Only department heads may raise limits")
    planned_load = (
        db.scalar(
            select(func.coalesce(func.sum(Topic.max_students), 0)).where(
                Topic.supervisor_id == supervisor.id,
                Topic.status.in_(
                    (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
                ),
            )
        )
        or 0
    ) + data.max_students
    if data.increase_supervisor_limit and planned_load > supervisor.max_students:
        supervisor.max_students = planned_load
        db.add(
            Notification(
                user_id=supervisor.user_id,
                kind=NotificationKind.SUPERVISOR_LIMIT_CHANGED,
                title="Изменён лимит нагрузки",
                body=f"Лимит повышен до {planned_load} студентов.",
                created_at=datetime.now(UTC),
                payload={"max_students": planned_load},
                is_read=False,
            )
        )

    is_manager_created = actor.role in (UserRole.ADMIN, UserRole.ZAVKAF)
    now = datetime.now(UTC) if is_manager_created else None
    topic = Topic(
        period_id=data.period_id,
        supervisor_id=supervisor.id,
        department_id=topic_department_id,
        created_by_user_id=actor.id,
        title=data.title,
        description=data.description,
        max_students=data.max_students,
        category=data.category,
        program_code=data.program_code,
        source=data.source,
        company_name=data.company_name,
        proposed_by_student_id=data.proposed_by_student_id,
        status=TopicStatus.PUBLISHED if is_manager_created else TopicStatus.DRAFT,
        published_at=now,
    )
    for position, stage_data in enumerate(data.stages):
        stage = TopicStage(
            title=stage_data.title,
            description=stage_data.description,
            position=position,
            due_at=stage_data.due_at,
            created_by_user_id=actor.id,
        )
        stage.history.append(
            TopicStageHistory(
                action="created",
                changed_by_user_id=actor.id,
                after_data={
                    "title": stage.title,
                    "description": stage.description,
                    "position": stage.position,
                    "due_at": stage.due_at.isoformat(),
                },
            )
        )
        topic.stages.append(stage)
    db.add(topic)
    if actor.role == UserRole.NAUCHRUK:
        notify_department_heads_about_overload(db, supervisor, planned_load, datetime.now(UTC))
    db.commit()
    db.refresh(topic)
    return topic


def topic_query(actor: User, *, status_filter: TopicStatus | None = None) -> Select[tuple[Topic]]:
    """Build the visibility query shared by list and detail endpoints."""
    statement = select(Topic)
    if status_filter is not None:
        statement = statement.where(Topic.status == status_filter)
    if actor.role == UserRole.STUDENT:
        return statement.where(Topic.status == TopicStatus.PUBLISHED)
    if actor.role == UserRole.ADMIN:
        return statement
    own_department = department_id(actor)
    if own_department is None:
        return statement.where(Topic.id == -1)
    statement = statement.where(Topic.department_id == own_department)
    if actor.role == UserRole.NAUCHRUK:
        statement = statement.where(Topic.supervisor.has(Teacher.user_id == actor.id))
    return statement


def get_topic(db: Session, actor: User, topic_id: int) -> Topic:
    """Load a topic only when it is visible to the caller."""
    statement = student_topic_query(actor) if actor.role == UserRole.STUDENT else topic_query(actor)
    topic = db.scalar(statement.where(Topic.id == topic_id))
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic


def list_visible_topics(
    db: Session,
    actor: User,
    topic_status: TopicStatus | None,
    period_id: int | None,
    department_id: int | None,
    supervisor_id: int | None,
    offset: int,
    limit: int,
) -> list[Topic]:
    """Read scoped topics with the HTTP filters, without mutating their lifecycle."""
    statement = (
        student_topic_query(actor)
        if actor.role == UserRole.STUDENT
        else topic_query(actor, status_filter=topic_status)
    )
    filters = (
        (Topic.status, topic_status),
        (Topic.period_id, period_id),
        (Topic.department_id, department_id),
        (Topic.supervisor_id, supervisor_id),
    )
    for column, value in filters:
        if value is not None:
            statement = statement.where(column == value)
    return list(db.scalars(statement.order_by(Topic.id).offset(offset).limit(limit)))


def moderate_topic(db: Session, actor: User, topic_id: int, data: TopicStatusUpdate) -> Topic:
    """Publish, reject, or archive a topic inside the moderator's department."""
    topic = lock_topic_lifecycle_rows(db, actor, topic_id)
    check_topic_scope(actor, topic)
    if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Only department heads may moderate topics")
    if data.status == TopicStatus.DRAFT:
        raise HTTPException(status_code=422, detail="A topic cannot be returned to draft")
    if topic.status == TopicStatus.ARCHIVED:
        raise HTTPException(status_code=409, detail="Archived topics cannot be moderated")
    if data.status == TopicStatus.DRAFT:
        raise HTTPException(status_code=422, detail="A topic cannot be returned to draft")
    if data.status == TopicStatus.CHANGES_REQUESTED and topic.status not in (
        TopicStatus.DRAFT,
        TopicStatus.CHANGES_REQUESTED,
    ):
        raise HTTPException(status_code=409, detail="Only proposed topics can be returned")
    if data.status == TopicStatus.PUBLISHED and topic.status not in (
        TopicStatus.DRAFT,
        TopicStatus.CHANGES_REQUESTED,
        TopicStatus.PUBLISHED,
    ):
        raise HTTPException(status_code=409, detail="Topic cannot be published from this status")
    if data.status in (TopicStatus.ARCHIVED, TopicStatus.REJECTED):
        check_topic_closure(db, topic.id)
    topic.status = data.status
    topic.last_moderation_comment = data.comment
    topic.published_at = datetime.now(UTC) if data.status == TopicStatus.PUBLISHED else None
    if data.status == TopicStatus.ARCHIVED:
        topic.archived_at = datetime.now(UTC)
        topic.archive_reason = TopicArchiveReason.DELETED
    else:
        topic.archived_at = None
        topic.archive_reason = None
    db.commit()
    db.refresh(topic)
    return topic


def update_returned_topic(db: Session, actor: User, topic_id: int, data: TopicUpdate) -> Topic:
    """Edit a topic only while it is explicitly returned for changes."""
    topic = lock_topic_lifecycle_rows(db, actor, topic_id)
    check_topic_scope(actor, topic)
    if actor.role not in (UserRole.NAUCHRUK, UserRole.ZAVKAF, UserRole.ADMIN):
        raise HTTPException(status_code=403, detail="Topic editing is not allowed")
    if actor.role == UserRole.NAUCHRUK and topic.supervisor.user_id != actor.id:
        raise HTTPException(status_code=403, detail="Topic belongs to another supervisor")
    if topic.status != TopicStatus.CHANGES_REQUESTED:
        raise HTTPException(status_code=409, detail="Only returned topics can be edited")
    if data.program_code is not None:
        program = db.get(AcademicProgram, data.program_code)
        if (
            program is None
            or program.department_id != topic.department_id
            or db.get(TeacherProgram, (topic.supervisor_id, program.code)) is None
        ):
            raise HTTPException(status_code=422, detail="Program is not available to this supervisor")
    for field in ("title", "description", "category", "program_code"):
        if field in data.model_fields_set:
            setattr(topic, field, getattr(data, field))
    db.commit()
    db.refresh(topic)
    return topic


def resubmit_returned_topic(db: Session, actor: User, topic_id: int) -> Topic:
    """Return an edited topic to the department moderation queue."""
    topic = lock_topic_lifecycle_rows(db, actor, topic_id)
    check_topic_scope(actor, topic)
    if actor.role == UserRole.NAUCHRUK and topic.supervisor.user_id != actor.id:
        raise HTTPException(status_code=403, detail="Topic belongs to another supervisor")
    if topic.status != TopicStatus.CHANGES_REQUESTED:
        raise HTTPException(status_code=409, detail="Only returned topics can be resubmitted")
    topic.status = TopicStatus.DRAFT
    topic.last_moderation_comment = None
    db.commit()
    db.refresh(topic)
    return topic


def update_topic_capacity(
    db: Session, actor: User, topic_id: int, data: TopicCapacityUpdate
) -> Topic:
    """Change capacity and any requested unassignments in one locked transaction."""
    reference = db.execute(
        select(Topic.supervisor_id, Topic.period_id).where(Topic.id == topic_id)
    ).one_or_none()
    if reference is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    supervisor_id, period_id = reference
    selected_ids = set(data.assignment_ids_to_cancel)
    selected_refs = list(
        db.execute(
            select(Assignment.id, Assignment.student_id, Assignment.topic_id).where(
                Assignment.id.in_(selected_ids)
            )
        )
    )
    if len(selected_refs) != len(selected_ids):
        raise HTTPException(status_code=404, detail="Assignment not found")
    if any(row.topic_id != topic_id for row in selected_refs):
        raise HTTPException(status_code=409, detail="Assignments must belong to this topic")
    pending_student_ids = set(
        db.scalars(
            select(Application.student_id).where(
                Application.topic_id == topic_id,
                Application.status == ApplicationStatus.PENDING,
            )
        )
    )
    locked_student_ids = pending_student_ids | {row.student_id for row in selected_refs}
    lock_participants(db, actor, student_ids=locked_student_ids, teacher_ids=[supervisor_id])
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=409, detail="Academic period not found")
    topic = lock_topic(db, topic_id)
    if topic.supervisor_id != supervisor_id or topic.period_id != period_id:
        raise HTTPException(status_code=409, detail="Topic changed; retry request")
    check_topic_scope(actor, topic)
    if topic.status in (TopicStatus.ARCHIVED, TopicStatus.REJECTED):
        raise HTTPException(status_code=409, detail="Closed topics cannot change capacity")
    current_pending_students = set(
        db.scalars(
            select(Application.student_id).where(
                Application.topic_id == topic_id,
                Application.status == ApplicationStatus.PENDING,
            )
        )
    )
    if not current_pending_students.issubset(locked_student_ids):
        db.rollback()
        raise HTTPException(status_code=409, detail="Applications changed; retry request")
    pending_applications = list(
        db.scalars(
            select(Application)
            .where(
                Application.topic_id == topic_id,
                Application.status == ApplicationStatus.PENDING,
            )
            .order_by(Application.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    active_assignments = list(
        db.scalars(
            select(Assignment)
            .where(
                Assignment.topic_id == topic.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
            .order_by(Assignment.id)
            .with_for_update()
        )
    )
    selected_assignments = [
        assignment for assignment in active_assignments if assignment.id in selected_ids
    ]
    if len(selected_assignments) != len(selected_ids):
        raise HTTPException(status_code=409, detail="Only active assignments can be cancelled")
    remaining_assignment_count = len(active_assignments) - len(selected_assignments)
    if data.max_students < remaining_assignment_count:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "capacity_below_active_assignments",
                "current_capacity": topic.max_students,
                "requested_capacity": data.max_students,
                "active_assignment_ids": [assignment.id for assignment in active_assignments],
                "active_student_ids": [
                    assignment.student_id
                    for assignment in active_assignments
                    if assignment.id not in selected_ids
                ],
            },
        )
    if data.increase_supervisor_limit and actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Only department heads may raise limits")
    now = datetime.now(UTC)
    for assignment in selected_assignments:
        assignment.status = AssignmentStatus.CANCELLED
        assignment.cancel_reason = data.cancellation_comment
        db.add(
            Notification(
                user_id=assignment.student.user_id,
                kind=NotificationKind.ASSIGNMENT_CANCELLED,
                title="Закрепление отменено",
                body=data.cancellation_comment,
                created_at=now,
                payload={"assignment_id": assignment.id, "topic_id": topic.id},
                is_read=False,
            )
        )
    topic.max_students = data.max_students
    if remaining_assignment_count >= data.max_students:
        reject_full_topic_applications(db, pending_applications, topic, actor.id, now)
    planned_load = (
        db.scalar(
            select(func.coalesce(func.sum(Topic.max_students), 0)).where(
                Topic.supervisor_id == supervisor_id,
                Topic.status.in_(
                    (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
                ),
            )
        )
        or 0
    )
    if data.increase_supervisor_limit and planned_load > topic.supervisor.max_students:
        topic.supervisor.max_students = planned_load
        db.add(
            Notification(
                user_id=topic.supervisor.user_id,
                kind=NotificationKind.SUPERVISOR_LIMIT_CHANGED,
                title="Изменён лимит нагрузки",
                body=f"Лимит повышен до {planned_load} студентов.",
                created_at=datetime.now(UTC),
                payload={"max_students": planned_load},
                is_read=False,
            )
        )
    elif actor.role == UserRole.NAUCHRUK:
        notify_department_heads_about_overload(
            db, topic.supervisor, planned_load, datetime.now(UTC)
        )
    db.commit()
    db.refresh(topic)
    return topic
