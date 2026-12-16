"""Topic stage-plan management and per-student submission/review operations."""

from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.models import (
    Assignment,
    AssignmentStageProgress,
    AssignmentStageSubmission,
    AssignmentStatus,
    Topic,
    TopicStage,
    TopicStageHistory,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.stages import TopicStageCreate, TopicStageUpdate
from backend.app.services.accounts import check_department_scope
from backend.app.services.activity import record_student_activity
from backend.app.services.locking import lock_participants, lock_topic
from backend.app.services.notifications import record_notification
from backend.app.services.profiles import require_supervisor_profile
from backend.app.services.topic import check_topic_scope, get_topic
from backend.app.services.workflow import as_utc, commit_workflow, workflow_now


def _stage_data(stage: TopicStage) -> dict[str, object]:
    return {
        "title": stage.title,
        "description": stage.description,
        "position": stage.position,
        "due_at": stage.due_at.isoformat(),
    }


def _topic_for_update(db: Session, actor: User, topic_id: int) -> Topic:
    if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF, UserRole.NAUCHRUK):
        raise HTTPException(status_code=403, detail="Only staff can change topic stages")
    lock_participants(db, actor)
    topic = lock_topic(db, topic_id)
    check_topic_scope(actor, topic)
    if topic.status in (TopicStatus.ARCHIVED, TopicStatus.REJECTED):
        raise HTTPException(status_code=409, detail="Closed topics cannot change their stage plan")
    return topic


def _active_assignments(db: Session, topic_id: int) -> list[Assignment]:
    return list(
        db.scalars(
            select(Assignment)
            .where(Assignment.topic_id == topic_id, Assignment.status == AssignmentStatus.ACTIVE)
            .order_by(Assignment.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )


def _progress_for_stage(
    db: Session, assignment_ids: list[int], stage_id: int
) -> list[AssignmentStageProgress]:
    if not assignment_ids:
        return []
    return list(
        db.scalars(
            select(AssignmentStageProgress)
            .where(
                AssignmentStageProgress.assignment_id.in_(assignment_ids),
                AssignmentStageProgress.topic_stage_id == stage_id,
            )
            .order_by(AssignmentStageProgress.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )


def list_topic_stages(db: Session, actor: User, topic_id: int) -> list[TopicStage]:
    if actor.role == UserRole.STUDENT:
        topic = get_topic(db, actor, topic_id)
    else:
        topic = db.get(Topic, topic_id)
        if topic is None:
            raise HTTPException(status_code=404, detail="Topic not found")
        check_topic_scope(actor, topic)
    return list(
        db.scalars(
            select(TopicStage)
            .where(TopicStage.topic_id == topic_id, TopicStage.archived_at.is_(None))
            .order_by(TopicStage.position, TopicStage.id)
        )
    )


def add_topic_stage(db: Session, actor: User, topic_id: int, data: TopicStageCreate) -> TopicStage:
    topic = _topic_for_update(db, actor, topic_id)
    max_position = db.scalar(
        select(func.max(TopicStage.position)).where(
            TopicStage.topic_id == topic.id,
            TopicStage.archived_at.is_(None),
        )
    )
    position = (max_position if max_position is not None else -1) + 1
    stage = TopicStage(
        topic_id=topic.id,
        title=data.title,
        description=data.description,
        position=position,
        due_at=data.due_at,
        created_by_user_id=actor.id,
    )
    db.add(stage)
    db.flush()
    stage.history.append(
        TopicStageHistory(
            action="created",
            changed_by_user_id=actor.id,
            after_data=_stage_data(stage),
        )
    )
    assignments = _active_assignments(db, topic.id)
    for assignment in assignments:
        assignment.stage_progress.append(
            AssignmentStageProgress(
                topic_stage=stage,
                title=stage.title,
                description=stage.description,
                position=stage.position,
                due_at=stage.due_at,
            )
        )
    commit_workflow(db)
    db.refresh(stage)
    return stage


def update_topic_stage(
    db: Session,
    actor: User,
    topic_id: int,
    stage_id: int,
    data: TopicStageUpdate,
) -> TopicStage:
    topic = _topic_for_update(db, actor, topic_id)
    stage = db.scalar(
        select(TopicStage)
        .where(
            TopicStage.id == stage_id,
            TopicStage.topic_id == topic.id,
            TopicStage.archived_at.is_(None),
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if stage is None:
        raise HTTPException(status_code=404, detail="Active topic stage not found")
    before = _stage_data(stage)
    stage.title = data.title
    stage.description = data.description
    stage.due_at = data.due_at
    stage.position = data.position
    stage.history.append(
        TopicStageHistory(
            action="updated",
            changed_by_user_id=actor.id,
            before_data=before,
            after_data=_stage_data(stage),
        )
    )
    assignments = _active_assignments(db, topic.id)
    progress_rows = _progress_for_stage(db, [row.id for row in assignments], stage.id)
    for progress in progress_rows:
        if progress.is_included and progress.completed_at is None:
            progress.title = stage.title
            progress.description = stage.description
            if progress.individual_due_at is None:
                progress.due_at = stage.due_at
            progress.position = stage.position
    commit_workflow(db)
    db.refresh(stage)
    return stage


def archive_topic_stage(db: Session, actor: User, topic_id: int, stage_id: int) -> None:
    topic = _topic_for_update(db, actor, topic_id)
    stage = db.scalar(
        select(TopicStage)
        .where(
            TopicStage.id == stage_id,
            TopicStage.topic_id == topic.id,
            TopicStage.archived_at.is_(None),
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if stage is None:
        raise HTTPException(status_code=404, detail="Active topic stage not found")
    now = workflow_now(db)
    before = _stage_data(stage)
    stage.archived_at = now
    stage.archived_by_user_id = actor.id
    stage.history.append(
        TopicStageHistory(
            action="archived",
            changed_by_user_id=actor.id,
            changed_at=now,
            before_data=before,
            after_data={**before, "archived_at": now.isoformat()},
        )
    )
    assignments = _active_assignments(db, topic.id)
    progress_rows = _progress_for_stage(db, [row.id for row in assignments], stage.id)
    for progress in progress_rows:
        if progress.completed_at is None:
            progress.is_included = False
    commit_workflow(db)


def _locked_assignment(db: Session, actor: User, assignment_id: int) -> Assignment:
    reference = db.execute(
        select(Assignment.student_id, Assignment.supervisor_id, Assignment.topic_id).where(
            Assignment.id == assignment_id
        )
    ).one_or_none()
    if reference is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    lock_participants(
        db,
        actor,
        student_ids=[reference.student_id],
        teacher_ids=[reference.supervisor_id],
    )
    topic = lock_topic(db, reference.topic_id)
    assignment = db.scalar(
        select(Assignment)
        .where(Assignment.id == assignment_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if assignment is None or assignment.topic_id != topic.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return assignment


def _check_assignment_read_scope(actor: User, assignment: Assignment) -> None:
    if actor.role == UserRole.STUDENT:
        if actor.student is None:
            raise HTTPException(status_code=409, detail="Student profile is required")
        if assignment.student_id != actor.student.id:
            raise HTTPException(status_code=404, detail="Assignment not found")
    elif actor.role == UserRole.NAUCHRUK:
        teacher = require_supervisor_profile(actor)
        if assignment.supervisor_id != teacher.id:
            raise HTTPException(status_code=404, detail="Assignment not found")
    elif actor.role == UserRole.ZAVKAF:
        check_department_scope(actor, assignment.topic.department_id)
    elif actor.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Insufficient role")


def assignment_stages(db: Session, actor: User, assignment_id: int) -> Assignment:
    statement = (
        select(Assignment)
        .where(Assignment.id == assignment_id)
        .options(
            selectinload(Assignment.topic),
            selectinload(Assignment.stage_progress).selectinload(
                AssignmentStageProgress.submissions
            ),
        )
    )
    assignment = db.scalar(statement)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    _check_assignment_read_scope(actor, assignment)
    return assignment


def change_individual_deadline(
    db: Session, actor: User, assignment_id: int, stage_id: int, due_at: datetime
) -> AssignmentStageProgress:
    assignment = _locked_assignment(db, actor, assignment_id)
    if actor.role not in (UserRole.NAUCHRUK, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Deadline changes require responsible staff")
    _check_assignment_read_scope(actor, assignment)
    if assignment.status != AssignmentStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only active assignments allow deadline changes")
    rows = _progress_for_stage(db, [assignment.id], stage_id)
    if not rows or not rows[0].is_included:
        raise HTTPException(status_code=404, detail="Assignment stage not found")
    progress = rows[0]
    if progress.completed_at is not None:
        raise HTTPException(status_code=409, detail="Accepted stage is closed")
    if progress.individual_due_at is not None and as_utc(progress.individual_due_at) == as_utc(due_at):
        return progress
    recipients = {assignment.student.user_id}
    if actor.role == UserRole.ZAVKAF:
        recipients.add(assignment.supervisor.user_id)
    for user_id in sorted(recipients):
        record_notification(
            db, user_id=user_id, kind=NotificationKind.STAGE_DEADLINE_CHANGED,
            title="Изменён индивидуальный срок этапа", body=progress.title,
            payload={"assignment_id": assignment.id, "stage_id": stage_id, "due_at": due_at.isoformat()},
            created_at=workflow_now(db),
        )
    progress.topic_stage.history.append(TopicStageHistory(
        action="updated",
        changed_by_user_id=actor.id,
        before_data={"assignment_id": assignment.id, "due_at": progress.due_at.isoformat()},
        after_data={"assignment_id": assignment.id, "due_at": due_at.isoformat()},
    ))
    progress.individual_due_at = due_at
    progress.due_at = due_at
    commit_workflow(db)
    db.refresh(progress)
    return progress


def submit_assignment_stage(
    db: Session,
    actor: User,
    assignment_id: int,
    stage_id: int,
    comment: str | None,
) -> AssignmentStageProgress:
    assignment = _locked_assignment(db, actor, assignment_id)
    if actor.role != UserRole.STUDENT or actor.student is None:
        raise HTTPException(status_code=403, detail="Only the assigned student can submit work")
    if assignment.student_id != actor.student.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if assignment.status != AssignmentStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only active assignments accept submissions")
    progress = db.scalar(
        select(AssignmentStageProgress)
        .where(
            AssignmentStageProgress.assignment_id == assignment.id,
            AssignmentStageProgress.topic_stage_id == stage_id,
        )
        .with_for_update()
        .options(selectinload(AssignmentStageProgress.submissions))
        .execution_options(populate_existing=True)
    )
    if progress is None or not progress.is_included:
        raise HTTPException(status_code=404, detail="Active assignment stage not found")
    if progress.completed_at is not None:
        raise HTTPException(status_code=409, detail="Completed stages cannot be resubmitted")
    submitted_at = workflow_now(db)
    progress.submissions.append(
        AssignmentStageSubmission(
            submitted_by_user_id=actor.id,
            submitted_at=submitted_at,
            comment=comment,
        )
    )
    record_student_activity(
        db,
        assignment.student_id,
        "stage_submission",
        submitted_at,
        assignment_id=assignment.id,
        stage_progress_id=progress.id,
    )
    record_notification(
        db,
        user_id=assignment.supervisor.user_id,
        kind=NotificationKind.STAGE_SUBMITTED,
        title="Студент отправил этап на проверку",
        body=progress.title,
        payload={
            "assignment_id": assignment.id,
            "stage_id": stage_id,
            "student_id": assignment.student_id,
        },
        created_at=submitted_at,
    )
    commit_workflow(db)
    db.refresh(progress)
    return progress


def _stage_for_review(
    db: Session,
    actor: User,
    assignment_id: int,
    stage_id: int,
) -> AssignmentStageProgress:
    assignment = _locked_assignment(db, actor, assignment_id)
    if actor.role != UserRole.NAUCHRUK:
        raise HTTPException(
            status_code=403, detail="Only the assigned supervisor can accept a stage"
        )
    teacher = require_supervisor_profile(actor)
    if assignment.supervisor_id != teacher.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if assignment.status != AssignmentStatus.ACTIVE:
        raise HTTPException(status_code=409, detail="Only active assignments can be reviewed")
    progress = db.scalar(
        select(AssignmentStageProgress)
        .where(
            AssignmentStageProgress.assignment_id == assignment.id,
            AssignmentStageProgress.topic_stage_id == stage_id,
        )
        .with_for_update()
        .options(selectinload(AssignmentStageProgress.submissions))
        .execution_options(populate_existing=True)
    )
    if progress is None or not progress.is_included:
        raise HTTPException(status_code=404, detail="Active assignment stage not found")
    if not progress.submissions:
        raise HTTPException(status_code=409, detail="A stage must be submitted before acceptance")
    if progress.completed_at is not None:
        raise HTTPException(status_code=409, detail="Stage has already been accepted")
    return progress


def receive_submission(
    db: Session, actor: User, assignment_id: int, stage_id: int, submission_id: int
) -> AssignmentStageSubmission:
    progress = _stage_for_review(db, actor, assignment_id, stage_id)
    submission = progress.submissions[-1]
    if submission.id != submission_id:
        raise HTTPException(status_code=409, detail="Reload the latest submission before receipt")
    if submission.received_at is None:
        received_at = workflow_now(db)
        submission.received_at = received_at
        submission.received_by_user_id = actor.id
        record_notification(
            db,
            user_id=progress.assignment.student.user_id,
            kind=NotificationKind.STAGE_RECEIVED,
            title="Научрук подтвердил получение материала",
            body=progress.title,
            payload={
                "assignment_id": assignment_id,
                "stage_id": stage_id,
                "submission_id": submission.id,
            },
            created_at=received_at,
        )
    commit_workflow(db)
    db.refresh(submission)
    return submission


def accept_assignment_stage(
    db: Session, actor: User, assignment_id: int, stage_id: int, comment: str | None
) -> AssignmentStageProgress:
    progress = _stage_for_review(db, actor, assignment_id, stage_id)
    if progress.submissions[-1].received_at is None:
        raise HTTPException(status_code=409, detail="Confirm receipt of the latest submission first")
    accepted_at = workflow_now(db)
    progress.completed_at = accepted_at
    progress.completed_by_user_id = actor.id
    progress.completion_comment = comment
    record_notification(
        db,
        user_id=progress.assignment.student.user_id,
        kind=NotificationKind.STAGE_ACCEPTED,
        title="Этап ВКР принят руководителем",
        body=comment or progress.title,
        payload={
            "assignment_id": assignment_id,
            "stage_id": stage_id,
        },
        created_at=accepted_at,
    )
    commit_workflow(db)
    db.refresh(progress)
    return progress
