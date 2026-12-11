"""Shared recording point for meaningful student activity."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models import (
    Assignment,
    AssignmentStageProgress,
    AssignmentStatus,
    AttentionSignal,
    StudentActivityEvent,
)
from backend.app.services.workflow import as_utc


def record_student_activity(
    db: Session,
    student_id: int,
    activity_type: str,
    occurred_at: datetime,
    *,
    assignment_id: int | None = None,
    stage_progress_id: int | None = None,
) -> None:
    """Append an activity event in the caller's transaction."""
    db.scalars(
        select(AssignmentStageProgress.id)
        .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
        .where(
            Assignment.student_id == student_id,
            Assignment.status == AssignmentStatus.ACTIVE,
        )
        .order_by(AssignmentStageProgress.id)
        .with_for_update(of=AssignmentStageProgress)
    ).all()
    db.add(
        StudentActivityEvent(
            student_id=student_id,
            activity_type=activity_type,
            occurred_at=occurred_at,
            assignment_id=assignment_id,
            stage_progress_id=stage_progress_id,
        )
    )
    open_signals = db.scalars(
        select(AttentionSignal)
        .join(
            AssignmentStageProgress,
            AttentionSignal.stage_progress_id == AssignmentStageProgress.id,
        )
        .join(Assignment, AssignmentStageProgress.assignment_id == Assignment.id)
        .where(
            Assignment.student_id == student_id,
            AttentionSignal.kind == "inactivity",
            AttentionSignal.status == "open",
        )
        .with_for_update(of=AttentionSignal)
    )
    for signal in open_signals:
        if signal.activity_at_detection is not None and as_utc(occurred_at) > as_utc(
            signal.activity_at_detection
        ):
            signal.status = "resolved"
            signal.resolved_at = occurred_at
            signal.resolution_type = "automatic"
            signal.resolution_comment = (
                "Автоматически снят после нового значимого действия студента."
            )
