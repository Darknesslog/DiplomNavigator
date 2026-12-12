"""Reconcile and review department-scoped student attention incidents."""

from datetime import datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app import config
from backend.app.models import (
    Assignment,
    AssignmentStageProgress,
    AssignmentStatus,
    AttentionSignal,
    Student,
    StudentActivityEvent,
    Teacher,
    Topic,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.attention import AttentionSignalResponse
from backend.app.services.notifications import record_notification
from backend.app.services.read_models import scoped_department
from backend.app.services.workflow import as_utc, workflow_now


def _signal_rows(db: Session, department_id: int):
    return db.execute(
        select(AttentionSignal, AssignmentStageProgress, Assignment, Topic, Student, User)
        .join(
            AssignmentStageProgress,
            AttentionSignal.stage_progress_id == AssignmentStageProgress.id,
        )
        .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
        .join(Topic, Assignment.topic_id == Topic.id)
        .join(Student, Assignment.student_id == Student.id)
        .join(User, Student.user_id == User.id)
        .where(Topic.department_id == department_id)
        .order_by(AttentionSignal.triggered_at.desc(), AttentionSignal.id.desc())
    ).all()


def _response(
    signal: AttentionSignal,
    progress: AssignmentStageProgress,
    assignment: Assignment,
    topic: Topic,
    student: Student,
    user: User,
) -> AttentionSignalResponse:
    return AttentionSignalResponse(
        id=signal.id,
        student_id=student.id,
        student_name=" ".join(
            part for part in (user.last_name, user.first_name, user.middle_name) if part
        ),
        assignment_id=assignment.id,
        topic_title=topic.title,
        stage_progress_id=progress.id,
        stage_title=progress.title,
        due_at=signal.due_at_snapshot,
        kind=signal.kind,
        reason=signal.reason,
        triggered_at=signal.triggered_at,
        status=signal.status,
        resolved_at=signal.resolved_at,
        resolved_by_user_id=signal.resolved_by_user_id,
        resolution_comment=signal.resolution_comment,
    )


def list_attention_signals(
    db: Session,
    actor: User,
    department_id: int | None,
    include_resolved: bool = False,
) -> list[AttentionSignalResponse]:
    """Read incidents only for the caller's authorized department."""
    department = scoped_department(db, actor, department_id)
    rows = _signal_rows(db, department.id)
    return [_response(*row) for row in rows if include_resolved or row[0].status == "open"]


def _latest_activity_by_student(db: Session, student_ids: set[int]) -> dict[int, datetime]:
    if not student_ids:
        return {}
    rows = db.execute(
        select(StudentActivityEvent.student_id, func.max(StudentActivityEvent.occurred_at))
        .where(StudentActivityEvent.student_id.in_(student_ids))
        .group_by(StudentActivityEvent.student_id)
    ).all()
    return {student_id: as_utc(occurred_at) for student_id, occurred_at in rows}


def reconcile_attention_signals(
    db: Session,
    actor: User,
    department_id: int | None,
) -> list[AttentionSignalResponse]:
    """Materialize current deadline/inactivity events and close stale inactivity alerts."""
    department = scoped_department(db, actor, department_id)
    now = as_utc(workflow_now(db))
    progress_rows = list(
        db.scalars(
            select(AssignmentStageProgress)
            .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
            .join(Topic, Assignment.topic_id == Topic.id)
            .where(Topic.department_id == department.id)
            .options(
                selectinload(AssignmentStageProgress.assignment)
                .selectinload(Assignment.student)
                .selectinload(Student.user),
                selectinload(AssignmentStageProgress.assignment).selectinload(Assignment.supervisor),
                selectinload(AssignmentStageProgress.assignment).selectinload(Assignment.topic),
                selectinload(AssignmentStageProgress.submissions),
            )
            .order_by(AssignmentStageProgress.id)
            .with_for_update(of=AssignmentStageProgress)
        )
    )
    student_ids = {row.assignment.student_id for row in progress_rows}
    activity_by_student = _latest_activity_by_student(db, student_ids)

    existing_rows = _signal_rows(db, department.id)
    signals_by_key = {row[0].event_key: row[0] for row in existing_rows}
    activity_by_progress: dict[int, datetime] = {}
    progress_by_id = {row.id: row for row in progress_rows}

    department_head_ids = sorted(
        set(
            db.scalars(
                select(Teacher.user_id)
                .join(Teacher.user)
                .where(
                    Teacher.department_id == department.id,
                    User.role == UserRole.ZAVKAF,
                    User.is_active.is_(True),
                )
            ).all()
        )
    )

    def remember_signal(
        progress: AssignmentStageProgress,
        *,
        event_key: str,
        kind: str,
        reason: str,
        triggered_at: datetime,
        due_at_snapshot: datetime,
        activity_at_detection: datetime | None,
    ) -> bool:
        signal = signals_by_key.get(event_key)
        if signal is None:
            signal = AttentionSignal(
                stage_progress_id=progress.id,
                event_key=event_key,
                kind=kind,
                reason=reason,
                triggered_at=triggered_at,
                due_at_snapshot=due_at_snapshot,
                activity_at_detection=activity_at_detection,
                status="open",
            )
            db.add(signal)
            signals_by_key[event_key] = signal
            return True
        if signal.status == "open" and signal.reason != reason:
            signal.reason = reason
        return False

    ratio = config.ATTENTION_INACTIVITY_RATIO
    for progress in progress_rows:
        assignment = progress.assignment
        if assignment.status == AssignmentStatus.CANCELLED or not progress.is_included:
            continue

        start = as_utc(progress.created_at)
        due = as_utc(progress.individual_due_at or progress.due_at)
        latest = max(
            start,
            as_utc(assignment.student.user.last_login_at)
            if assignment.student.user.last_login_at
            else start,
            activity_by_student.get(assignment.student_id, start),
            *(as_utc(submission.submitted_at) for submission in progress.submissions),
        )
        activity_by_progress[progress.id] = latest

        submissions = sorted(as_utc(submission.submitted_at) for submission in progress.submissions)
        if now >= due and (not submissions or submissions[0] > due):
            reason = "deadline_missed" if submissions else "no_progress"
            event_key = f"deadline:{progress.id}:{due.isoformat()}"
            created = remember_signal(
                progress,
                event_key=event_key,
                kind="deadline",
                reason=reason,
                triggered_at=due,
                due_at_snapshot=due,
                activity_at_detection=latest,
            )
            if created and assignment.supervisor is not None:
                record_notification(
                    db,
                    user_id=assignment.supervisor.user_id,
                    kind=NotificationKind.STUDENT_DEADLINE_OVERDUE,
                    title="Просрочен срок этапа студентом",
                    body=f"Этап «{progress.title}» по теме «{assignment.topic.title}» ({reason}).",
                    payload={
                        "assignment_id": assignment.id,
                        "stage_progress_id": progress.id,
                        "student_id": assignment.student_id,
                        "event_key": event_key,
                        "reason": reason,
                    },
                    created_at=now,
                )

        if progress.completed_at is not None or assignment.status != AssignmentStatus.ACTIVE:
            continue

        if now > due and submissions and submissions[0] <= due:
            event_key = f"supervisor_review:{progress.id}:{due.isoformat()}"
            created = remember_signal(
                progress,
                event_key=event_key,
                kind="supervisor_deadline",
                reason="supervisor_review_overdue",
                triggered_at=due,
                due_at_snapshot=due,
                activity_at_detection=latest,
            )
            if created:
                payload = {
                    "assignment_id": assignment.id,
                    "stage_progress_id": progress.id,
                    "student_id": assignment.student_id,
                    "supervisor_id": assignment.supervisor_id,
                    "event_key": event_key,
                    "reason": "supervisor_review_overdue",
                }
                for head_user_id in department_head_ids:
                    record_notification(
                        db,
                        user_id=head_user_id,
                        kind=NotificationKind.SUPERVISOR_REVIEW_OVERDUE,
                        title="Задержка проверки этапа научруком",
                        body=(
                            f"Этап «{progress.title}» по теме «{assignment.topic.title}» "
                            "сдан в срок, но проверка научным руководителем просрочена."
                        ),
                        payload=payload,
                        created_at=now,
                    )
                record_notification(
                    db,
                    user_id=assignment.student.user_id,
                    kind=NotificationKind.STAGE_ATTENTION_NOTICE,
                    title="Задержка проверки этапа ВКР",
                    body=(
                        f"Этап «{progress.title}» ожидает проверки после срока; "
                        "информация передана на кафедру."
                    ),
                    payload=payload,
                    created_at=now,
                )

        duration = due - start
        if now < due and duration.total_seconds() > 0:
            inactivity_trigger = latest + timedelta(seconds=duration.total_seconds() * ratio)
            if inactivity_trigger <= now:
                event_key = f"inactivity:{progress.id}:{latest.isoformat()}"
                created = remember_signal(
                    progress,
                    event_key=event_key,
                    kind="inactivity",
                    reason="inactivity",
                    triggered_at=inactivity_trigger,
                    due_at_snapshot=due,
                    activity_at_detection=latest,
                )
                if created and assignment.supervisor is not None:
                    record_notification(
                        db,
                        user_id=assignment.supervisor.user_id,
                        kind=NotificationKind.STUDENT_DEADLINE_OVERDUE,
                        title="Нет активности студента по этапу",
                        body=f"По этапу «{progress.title}» давно нет активности студента.",
                        payload={
                            "assignment_id": assignment.id,
                            "stage_progress_id": progress.id,
                            "student_id": assignment.student_id,
                            "event_key": event_key,
                            "reason": "inactivity",
                        },
                        created_at=now,
                    )

    for signal, progress, assignment, _topic, _student, _user in existing_rows:
        if signal.status != "open" or signal.kind != "inactivity":
            continue
        latest_activity = activity_by_progress.get(progress.id)
        stage_no_longer_active = (
            progress.id not in progress_by_id
            or assignment.status != AssignmentStatus.ACTIVE
            or not progress.is_included
            or progress.completed_at is not None
        )
        if stage_no_longer_active or (
            latest_activity is not None
            and signal.activity_at_detection is not None
            and latest_activity > as_utc(signal.activity_at_detection)
        ):
            signal.status = "resolved"
            signal.resolved_at = now
            signal.resolution_type = "automatic"
            signal.resolution_comment = (
                "Автоматически снят: этап закрыт или исключён из активного плана."
                if stage_no_longer_active
                else "Автоматически снят после нового значимого действия студента."
            )

    db.commit()
    return list_attention_signals(db, actor, department.id)


def resolve_attention_signal(
    db: Session,
    actor: User,
    signal_id: int,
    department_id: int | None,
    comment: str,
) -> AttentionSignalResponse:
    """Resolve an open incident, preserving its author, timestamp, and comment."""
    department = scoped_department(db, actor, department_id)
    row = db.execute(
        select(AttentionSignal, AssignmentStageProgress, Assignment, Topic, Student, User)
        .join(
            AssignmentStageProgress,
            AttentionSignal.stage_progress_id == AssignmentStageProgress.id,
        )
        .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
        .join(Topic, Assignment.topic_id == Topic.id)
        .join(Student, Assignment.student_id == Student.id)
        .join(User, Student.user_id == User.id)
        .where(
            AttentionSignal.id == signal_id,
            Topic.department_id == department.id,
        )
        .with_for_update(of=AttentionSignal)
    ).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Attention signal not found")
    signal = row[0]
    if signal.status != "open":
        raise HTTPException(status_code=409, detail="Attention signal is already resolved")
    signal.status = "resolved"
    signal.resolved_at = as_utc(workflow_now(db))
    signal.resolved_by_user_id = actor.id
    signal.resolution_type = "manual"
    signal.resolution_comment = comment.strip()
    db.commit()
    return _response(*row)
