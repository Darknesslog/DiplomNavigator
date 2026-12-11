"""Editable topic plans and student-specific stage workflow endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response, status

from backend.app.dependencies import CurrentUser, DbSession, require_roles
from backend.app.models import User, UserRole
from backend.app.schemas.feedback import MyStageFeedback, StageFeedbackWrite
from backend.app.schemas.stages import (
    AssignmentStageResponse,
    AssignmentStagesResponse,
    IndividualDeadline,
    StageAcceptance,
    StageSubmissionCreate,
    StageSubmissionResponse,
    TopicStageCreate,
    TopicStageResponse,
    TopicStageUpdate,
)
from backend.app.services.feedback import my_feedback_by_stage, save_stage_feedback
from backend.app.services.stages import (
    accept_assignment_stage,
    add_topic_stage,
    archive_topic_stage,
    assignment_stages,
    change_individual_deadline,
    list_topic_stages,
    receive_submission,
    submit_assignment_stage,
    update_topic_stage,
)

router = APIRouter(tags=["thesis stages"])
Student = Annotated[User, Depends(require_roles(UserRole.STUDENT))]
Supervisor = Annotated[User, Depends(require_roles(UserRole.NAUCHRUK))]
TopicStaff = Annotated[
    User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF, UserRole.NAUCHRUK))
]


@router.get("/topics/{topic_id}/stages", response_model=list[TopicStageResponse])
def read_topic_stages(topic_id: int, db: DbSession, actor: CurrentUser) -> list[TopicStageResponse]:
    """Return the active, data-configured plan visible to the caller."""
    return list_topic_stages(db, actor, topic_id)


@router.post(
    "/topics/{topic_id}/stages",
    response_model=TopicStageResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_topic_stage(
    topic_id: int, data: TopicStageCreate, db: DbSession, actor: TopicStaff
) -> TopicStageResponse:
    """Append a stage to the topic plan and active assignments."""
    return TopicStageResponse.model_validate(add_topic_stage(db, actor, topic_id, data))


@router.put(
    "/topics/{topic_id}/stages/{stage_id}",
    response_model=TopicStageResponse,
    responses={404: {"description": "Topic or active stage not found"}},
)
def edit_topic_stage(
    topic_id: int,
    stage_id: int,
    data: TopicStageUpdate,
    db: DbSession,
    actor: TopicStaff,
) -> TopicStageResponse:
    """Edit a stage; incomplete active assignments receive the changed plan data."""
    return TopicStageResponse.model_validate(
        update_topic_stage(db, actor, topic_id, stage_id, data)
    )


@router.delete(
    "/topics/{topic_id}/stages/{stage_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {"description": "Topic or active stage not found"}},
)
def remove_topic_stage(topic_id: int, stage_id: int, db: DbSession, actor: TopicStaff) -> Response:
    """Archive a stage without deleting its student submissions or history."""
    archive_topic_stage(db, actor, topic_id, stage_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/works/{assignment_id}/stages", response_model=AssignmentStagesResponse)
def read_assignment_stages(
    assignment_id: int, db: DbSession, actor: CurrentUser
) -> AssignmentStagesResponse:
    """Return stage snapshots and calculated readiness within the caller's scope."""
    assignment = assignment_stages(db, actor, assignment_id)
    own_feedback = my_feedback_by_stage(db, actor, assignment.id)
    return AssignmentStagesResponse(
        assignment_id=assignment.id,
        stage_count=assignment.stage_count,
        completed_stage_count=assignment.completed_stage_count,
        readiness_percent=assignment.readiness_percent,
        stages=[
            AssignmentStageResponse(
                **{
                    **AssignmentStageResponse.model_validate(progress).model_dump(),
                    "my_feedback": own_feedback.get(progress.id),
                }
            )
            for progress in assignment.stage_progress
        ],
    )


@router.post(
    "/works/{assignment_id}/stages/{stage_id}/submissions",
    response_model=StageSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
    responses={404: {"description": "Assignment or active stage not found"}},
)
def submit_stage_work(
    assignment_id: int,
    stage_id: int,
    data: StageSubmissionCreate,
    db: DbSession,
    actor: Student,
) -> StageSubmissionResponse:
    """Record a student submission event without requiring file storage."""
    progress = submit_assignment_stage(db, actor, assignment_id, stage_id, data.comment)
    return StageSubmissionResponse.model_validate(progress.submissions[-1])


@router.patch(
    "/works/{assignment_id}/stages/{stage_id}/deadline", response_model=AssignmentStageResponse
)
def edit_individual_deadline(
    assignment_id: int,
    stage_id: int,
    data: IndividualDeadline,
    db: DbSession,
    actor: Annotated[User, Depends(require_roles(UserRole.NAUCHRUK, UserRole.ZAVKAF))],
) -> AssignmentStageResponse:
    return AssignmentStageResponse.model_validate(
        change_individual_deadline(db, actor, assignment_id, stage_id, data.due_at)
    )


@router.put(
    "/works/{assignment_id}/stages/{stage_id}/submissions/{submission_id}/receipt",
    response_model=StageSubmissionResponse,
)
def confirm_receipt(
    assignment_id: int, stage_id: int, submission_id: int, db: DbSession, actor: Supervisor
) -> StageSubmissionResponse:
    return StageSubmissionResponse.model_validate(
        receive_submission(db, actor, assignment_id, stage_id, submission_id)
    )


@router.post(
    "/works/{assignment_id}/stages/{stage_id}/accept",
    response_model=AssignmentStageResponse,
    responses={404: {"description": "Assignment or active stage not found"}},
)
def accept_stage_work(
    assignment_id: int,
    stage_id: int,
    data: StageAcceptance,
    db: DbSession,
    actor: Supervisor,
) -> AssignmentStageResponse:
    """Accept a submitted stage; only this action contributes to readiness."""
    progress = accept_assignment_stage(db, actor, assignment_id, stage_id, data.comment)
    return AssignmentStageResponse.model_validate(progress)


@router.put(
    "/works/{assignment_id}/stages/{stage_id}/feedback/me",
    response_model=MyStageFeedback,
)
def save_my_stage_feedback(
    assignment_id: int,
    stage_id: int,
    data: StageFeedbackWrite,
    db: DbSession,
    actor: Annotated[User, Depends(require_roles(UserRole.STUDENT, UserRole.NAUCHRUK))],
) -> MyStageFeedback:
    """Create or edit only the caller's own feedback after stage acceptance."""
    return save_stage_feedback(db, actor, assignment_id, stage_id, data.rating, data.comment)
