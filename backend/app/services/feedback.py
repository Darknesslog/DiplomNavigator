"""Private participant feedback, department review, and low-rating signals."""

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, aliased, selectinload

from backend.app.models import (
    Assignment,
    AssignmentStageFeedback,
    AssignmentStageFeedbackHistory,
    AssignmentStageProgress,
    AssignmentStatus,
    AttentionSignal,
    Student,
    Teacher,
    Topic,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.feedback import (
    DepartmentFeedbackItem,
    FeedbackHistoryEntry,
    MyStageFeedback,
)
from backend.app.services.notifications import record_notification
from backend.app.services.profiles import require_supervisor_profile
from backend.app.services.read_models import scoped_department
from backend.app.services.stages import _locked_assignment
from backend.app.services.workflow import workflow_now

LOW_RATING_THRESHOLD = 3


def _full_name(user: User) -> str:
    return " ".join(part for part in (user.last_name, user.first_name, user.middle_name) if part)


def my_feedback_by_stage(
    db: Session, actor: User, assignment_id: int
) -> dict[int, MyStageFeedback]:
    """Return only the caller's own feedback keyed by individual stage progress."""
    rows = db.scalars(
        select(AssignmentStageFeedback)
        .join(AssignmentStageProgress)
        .where(
            AssignmentStageProgress.assignment_id == assignment_id,
            AssignmentStageFeedback.author_user_id == actor.id,
        )
    )
    return {row.stage_progress_id: MyStageFeedback.model_validate(row) for row in rows}


def save_stage_feedback(
    db: Session,
    actor: User,
    assignment_id: int,
    topic_stage_id: int,
    rating: int,
    comment: str | None,
) -> MyStageFeedback:
    """Create or revise the actor's feedback without exposing the recipient's."""
    assignment = _locked_assignment(db, actor, assignment_id)
    if actor.role == UserRole.STUDENT:
        if actor.student is None or actor.student.id != assignment.student_id:
            raise HTTPException(status_code=404, detail="Assignment not found")
        author_role = UserRole.STUDENT.value
        recipient_user_id = db.scalar(
            select(Teacher.user_id).where(Teacher.id == assignment.supervisor_id)
        )
    elif actor.role == UserRole.NAUCHRUK:
        teacher = require_supervisor_profile(actor)
        if teacher.id != assignment.supervisor_id:
            raise HTTPException(status_code=404, detail="Assignment not found")
        author_role = UserRole.NAUCHRUK.value
        recipient_user_id = db.scalar(
            select(Student.user_id).where(Student.id == assignment.student_id)
        )
    else:
        raise HTTPException(
            status_code=403, detail="Only assignment participants can leave feedback"
        )
    if recipient_user_id is None:
        raise HTTPException(status_code=409, detail="Feedback recipient profile is unavailable")
    if assignment.status == AssignmentStatus.CANCELLED:
        raise HTTPException(status_code=409, detail="Cancelled assignments do not accept feedback")

    progress = db.scalar(
        select(AssignmentStageProgress)
        .where(
            AssignmentStageProgress.assignment_id == assignment.id,
            AssignmentStageProgress.topic_stage_id == topic_stage_id,
        )
        .with_for_update()
    )
    if progress is None:
        raise HTTPException(status_code=404, detail="Assignment stage not found")
    if progress.completed_at is None:
        raise HTTPException(status_code=409, detail="Feedback is available after stage acceptance")

    feedback = db.scalar(
        select(AssignmentStageFeedback)
        .where(
            AssignmentStageFeedback.stage_progress_id == progress.id,
            AssignmentStageFeedback.author_user_id == actor.id,
        )
        .options(selectinload(AssignmentStageFeedback.history))
        .with_for_update()
    )
    previous_rating = feedback.rating if feedback else None
    previous_comment = feedback.comment if feedback else None
    now = workflow_now(db)
    cleaned_comment = comment.strip() or None if comment is not None else None
    if feedback is None:
        feedback = AssignmentStageFeedback(
            stage_progress_id=progress.id,
            author_user_id=actor.id,
            recipient_user_id=recipient_user_id,
            author_role=author_role,
            rating=rating,
            comment=cleaned_comment,
            created_at=now,
            updated_at=now,
        )
        db.add(feedback)
        db.flush()
    else:
        feedback.rating = rating
        feedback.comment = cleaned_comment
        feedback.updated_at = now

    history = AssignmentStageFeedbackHistory(
        feedback_id=feedback.id,
        changed_by_user_id=actor.id,
        changed_at=now,
        previous_rating=previous_rating,
        previous_comment=previous_comment,
        rating=rating,
        comment=cleaned_comment,
    )
    db.add(history)
    db.flush()

    entered_low_rating = rating < LOW_RATING_THRESHOLD and (
        previous_rating is None or previous_rating >= LOW_RATING_THRESHOLD
    )
    if entered_low_rating:
        if author_role == UserRole.STUDENT.value:
            department_id = db.scalar(
                select(Topic.department_id).where(Topic.id == assignment.topic_id)
            )
            head_ids = db.scalars(
                select(Teacher.user_id)
                .join(Teacher.user)
                .where(
                    Teacher.department_id == department_id,
                    User.role == UserRole.ZAVKAF,
                    User.is_active.is_(True),
                )
            )
            for head_id in head_ids:
                record_notification(
                    db,
                    user_id=head_id,
                    kind=NotificationKind.LOW_STAGE_FEEDBACK,
                    title="Получена низкая оценка обратной связи",
                    body="Завкафедре доступен отзыв по этапу ВКР.",
                    payload={"feedback_id": feedback.id, "assignment_id": assignment.id},
                    created_at=now,
                )
        else:
            due_at = progress.individual_due_at or progress.due_at
            db.add(
                AttentionSignal(
                    stage_progress_id=progress.id,
                    source_feedback_id=feedback.id,
                    event_key=f"feedback-low:{feedback.id}:{history.id}",
                    kind="feedback",
                    reason="low_rating",
                    triggered_at=now,
                    due_at_snapshot=due_at,
                    status="open",
                )
            )
    elif (
        author_role == UserRole.NAUCHRUK.value
        and previous_rating is not None
        and previous_rating < LOW_RATING_THRESHOLD
        and rating >= LOW_RATING_THRESHOLD
    ):
        open_signals = db.scalars(
            select(AttentionSignal)
            .where(
                AttentionSignal.source_feedback_id == feedback.id,
                AttentionSignal.status == "open",
            )
            .with_for_update()
        )
        for signal in open_signals:
            signal.status = "resolved"
            signal.resolved_at = now
            signal.resolution_type = "automatic"
            signal.resolution_comment = (
                "Автоматически закрыт после исправления оценки на 3 или выше."
            )

    db.commit()
    db.refresh(feedback)
    return MyStageFeedback.model_validate(feedback)


def department_feedback(
    db: Session,
    actor: User,
    department_id: int | None,
    author_role: str,
    offset: int,
    limit: int,
) -> list[DepartmentFeedbackItem]:
    """Return full feedback and its edit history only to the scoped department head."""
    if author_role not in (UserRole.STUDENT.value, UserRole.NAUCHRUK.value):
        raise HTTPException(status_code=422, detail="author_role must be student or nauchruk")
    department = scoped_department(db, actor, department_id)
    author = aliased(User)
    recipient = aliased(User)
    student_user = aliased(User)
    supervisor_user = aliased(User)
    rows = db.execute(
        select(
            AssignmentStageFeedback,
            author,
            recipient,
            student_user,
            supervisor_user,
            AssignmentStageProgress,
            Topic,
        )
        .select_from(AssignmentStageFeedback)
        .join(
            AssignmentStageProgress,
            AssignmentStageFeedback.stage_progress_id == AssignmentStageProgress.id,
        )
        .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
        .join(Topic, Assignment.topic_id == Topic.id)
        .join(Student, Assignment.student_id == Student.id)
        .join(Teacher, Assignment.supervisor_id == Teacher.id)
        .join(author, AssignmentStageFeedback.author_user_id == author.id)
        .join(recipient, AssignmentStageFeedback.recipient_user_id == recipient.id)
        .join(student_user, Student.user_id == student_user.id)
        .join(supervisor_user, Teacher.user_id == supervisor_user.id)
        .where(
            Topic.department_id == department.id,
            AssignmentStageFeedback.author_role == author_role,
        )
        .options(selectinload(AssignmentStageFeedback.history))
        .order_by(AssignmentStageFeedback.updated_at.desc(), AssignmentStageFeedback.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return [
        DepartmentFeedbackItem(
            id=feedback.id,
            author_role=feedback.author_role,
            author_name=_full_name(author_row),
            recipient_name=_full_name(recipient_row),
            student_name=_full_name(student_row),
            supervisor_name=_full_name(supervisor_row),
            topic_title=topic.title,
            stage_title=progress.title,
            rating=feedback.rating,
            comment=feedback.comment,
            created_at=feedback.created_at,
            updated_at=feedback.updated_at,
            history=[FeedbackHistoryEntry.model_validate(entry) for entry in feedback.history],
        )
        for (
            feedback,
            author_row,
            recipient_row,
            student_row,
            supervisor_row,
            progress,
            topic,
        ) in rows
    ]
