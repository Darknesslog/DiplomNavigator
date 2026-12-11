"""Atomic department interventions using the same workflow rules as supervisors."""

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.models import (
    Application,
    ApplicationStatus,
    ApplicationStatusHistory,
    Assignment,
    AssignmentStatus,
    Notification,
    Teacher,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.management import LimitUpdateResponse, ManualAssignmentCreate
from backend.app.services.accounts import check_department_scope
from backend.app.services.application import reject_full_topic_applications
from backend.app.services.assignment_records import new_assignment
from backend.app.services.locking import lock_participants
from backend.app.services.read_models import workload_card, workload_query
from backend.app.services.workflow import (
    check_locked_assignment_capacity,
    commit_workflow,
    lock_workflow_rows,
    withdraw_other_applications,
    workflow_now,
)


def update_limit(db: Session, actor: User, teacher_id: int, maximum: int) -> LimitUpdateResponse:
    """Lock the same teacher row used by approvals and recalculate department workload."""
    lock_participants(db, actor, teacher_ids=[teacher_id])
    teacher = db.scalar(select(Teacher).where(Teacher.id == teacher_id).with_for_update())
    if teacher is None:
        raise HTTPException(status_code=404, detail="Supervisor not found")
    check_department_scope(actor, teacher.department_id)
    rows = list(
        db.execute(
            workload_query()
            .where(Teacher.department_id == teacher.department_id)
            .order_by(Teacher.id)
        )
    )
    own_row = next((row for row in rows if row[0].id == teacher.id), None)
    if own_row is None:
        raise HTTPException(status_code=409, detail="Supervisor is unavailable")
    _, own_load, _ = own_row
    if maximum < own_load:
        raise HTTPException(status_code=409, detail="Limit cannot be below current load")
    teacher.max_students = maximum
    db.add(
        Notification(
            user_id=teacher.user_id,
            kind=NotificationKind.SUPERVISOR_LIMIT_CHANGED,
            title="Изменён лимит нагрузки",
            body=f"Заведующий кафедрой установил лимит {maximum} студентов.",
            created_at=workflow_now(db),
            payload={"max_students": maximum},
            is_read=False,
        )
    )
    commit_workflow(db)
    # Re-read every profile after the commit; load is derived, never a cached counter.
    cards = [
        workload_card(profile, load, planned_load)
        for profile, load, planned_load in db.execute(
            workload_query()
            .where(Teacher.department_id == teacher.department_id)
            .order_by(Teacher.id)
        )
    ]
    return LimitUpdateResponse(
        supervisor=next(card for card in cards if card.supervisor_id == teacher.id),
        department_workload=cards,
    )


def manually_assign(db: Session, actor: User, data: ManualAssignmentCreate) -> Assignment:
    """Assign as a manager even in a closed period; capacity/scope still apply."""
    rows = lock_workflow_rows(
        db, actor, data.student_id, data.topic_id, include_topic_applications=True
    )
    topic = rows.topic
    if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Management role is required")
    check_department_scope(actor, topic.department_id)
    if topic.status != TopicStatus.PUBLISHED:
        raise HTTPException(status_code=409, detail="Only published topics can be assigned")
    if db.scalar(
        select(Application.id).where(
            Application.topic_id == topic.id,
            Application.student_id == data.student_id,
            Application.status.in_((ApplicationStatus.PENDING, ApplicationStatus.APPROVED)),
        )
    ) is not None:
        raise HTTPException(status_code=409, detail="Decide the existing application first")
    teacher = check_locked_assignment_capacity(
        db, rows, actor, increase_limit=data.increase_supervisor_limit
    )
    now = workflow_now(db)
    application = Application(
        student_id=data.student_id,
        topic_id=topic.id,
        status=ApplicationStatus.APPROVED,
        motivation=data.comment,
        decided_by_user_id=actor.id,
        decided_at=now,
        decision_comment=data.comment,
    )
    application.history.append(
        ApplicationStatusHistory(
            from_status=None,
            to_status=ApplicationStatus.APPROVED,
            changed_by_user_id=actor.id,
            comment=data.comment,
            created_at=now,
        )
    )
    assignment = new_assignment(
        data.student_id,
        topic,
        teacher.id,
        actor.id,
        now,
        data.comment,
    )
    db.add_all([application, assignment])
    withdraw_other_applications(
        rows.applications, actor.id, now, student_id=data.student_id
    )
    # Flush also assigns the application's identity for the notification.
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Assignment conflicts with existing data"
        ) from None
    topic_load = (
        db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.topic_id == topic.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        or 0
    )
    if topic_load >= topic.max_students:
        reject_full_topic_applications(db, rows.applications, topic, actor.id, now)
    db.add(
        Notification(
            user_id=application.student.user_id,
            kind=NotificationKind.APPLICATION_APPROVED,
            title="Тема назначена кафедрой",
            body=data.comment,
            created_at=now,
            payload={"application_id": application.id, "assignment_id": assignment.id},
            is_read=False,
        )
    )
    commit_workflow(db)
    db.refresh(assignment)
    return assignment


def cancel_assignment(
    db: Session, actor: User, assignment_id: int, comment: str
) -> Assignment:
    """Cancel one active assignment with a reason and a student notification."""
    reference = db.execute(
        select(Assignment.student_id, Assignment.topic_id).where(Assignment.id == assignment_id)
    ).one_or_none()
    if reference is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    student_id, topic_id = reference
    rows = lock_workflow_rows(db, actor, student_id, topic_id)
    if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Management role is required")
    check_department_scope(actor, rows.topic.department_id)
    assignment = db.scalar(
        select(Assignment)
        .where(Assignment.id == assignment_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if assignment.status != AssignmentStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only active assignments can be cancelled")
    now = workflow_now(db)
    assignment.status = AssignmentStatus.CANCELLED
    assignment.cancel_reason = comment
    db.add(
        Notification(
            user_id=rows.student.user_id,
            kind=NotificationKind.ASSIGNMENT_CANCELLED,
            title="Закрепление отменено",
            body=comment,
            created_at=now,
            payload={"assignment_id": assignment.id, "topic_id": topic_id},
            is_read=False,
        )
    )
    commit_workflow(db)
    db.refresh(assignment)
    return assignment
