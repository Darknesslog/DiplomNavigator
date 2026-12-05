"""Build the assignment and its initial audit event as one in-memory record."""

from datetime import datetime

from backend.app.models import (
    Assignment,
    AssignmentProgressHistory,
    AssignmentStage,
    AssignmentStageProgress,
    AssignmentStatus,
    Topic,
)


def new_assignment(
    student_id: int,
    topic: Topic,
    supervisor_id: int,
    actor_id: int,
    assigned_at: datetime,
    comment: str | None,
) -> Assignment:
    """Share initial state between approval and manual assignment; caller owns commit."""
    assignment = Assignment(
        student_id=student_id,
        topic_id=topic.id,
        supervisor_id=supervisor_id,
        status=AssignmentStatus.ACTIVE,
        assigned_at=assigned_at,
        progress_percent=0,
        current_stage=AssignmentStage.IN_PROGRESS,
    )
    assignment.progress_history.append(
        AssignmentProgressHistory(
            changed_by_user_id=actor_id,
            changed_at=assigned_at,
            current_stage=AssignmentStage.IN_PROGRESS,
            progress_percent=0,
            comment=comment,
        )
    )
    assignment.stage_progress.extend(
        AssignmentStageProgress(
            topic_stage=stage,
            title=stage.title,
            description=stage.description,
            position=stage.position,
            due_at=stage.due_at,
        )
        for stage in topic.stages
        if stage.archived_at is None
    )
    return assignment
