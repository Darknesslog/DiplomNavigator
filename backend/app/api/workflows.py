"""Supervisor work aliases, department overrides, and recipient notifications."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from backend.app.dependencies import CurrentUser, DbSession, require_roles
from backend.app.models import (
    AssignmentStatus,
    User,
    UserRole,
)
from backend.app.schemas.application import StudentApplicationResponse
from backend.app.schemas.dashboard import AssignmentDetail
from backend.app.schemas.management import (
    AssignmentCancellation,
    LimitUpdateResponse,
    ManualAssignmentCreate,
    NotificationResponse,
    PeriodResponse,
    StudyGroupResponse,
    SupervisorGroupScopeResponse,
    SupervisorGroupScopeUpdate,
    SupervisorLimitUpdate,
)
from backend.app.schemas.supervisor import (
    AdmissionRevocation,
    ApplicationDecision,
    AssignmentProgressUpdate,
    AssignmentResponse,
    ProgressHistoryEntry,
)
from backend.app.services import directories
from backend.app.services.group_scope import (
    supervisor_group_scope,
    update_supervisor_group_scope,
)
from backend.app.services.management import cancel_assignment, manually_assign, update_limit
from backend.app.services.progress import revoke_admission, update_assignment_progress
from backend.app.services.read_models import (
    assignment_progress_history,
    student_assignments,
    supervisor_assignments,
)
from backend.app.services.supervisor import decide_application

router = APIRouter(tags=["workflows"])
Supervisor = Annotated[User, Depends(require_roles(UserRole.NAUCHRUK))]
Manager = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF))]
DecisionActor = Annotated[
    User, Depends(require_roles(UserRole.NAUCHRUK, UserRole.ZAVKAF, UserRole.ADMIN))
]
Offset = Annotated[int, Query(ge=0)]
Limit = Annotated[int, Query(ge=1, le=100)]


@router.get("/supervisor/works", response_model=list[AssignmentDetail])
def supervisor_works(
    db: DbSession,
    actor: Supervisor,
    work_status: Annotated[AssignmentStatus | None, Query(alias="status")] = None,
    offset: Offset = 0,
    limit: Limit = 50,
) -> list[AssignmentDetail]:
    """Read assigned students, topics, stages and percentages owned by this supervisor."""
    return supervisor_assignments(db, actor, offset, limit, work_status)


@router.patch("/reservations/{application_id}/approve", response_model=StudentApplicationResponse)
def approve_reservation(
    application_id: int,
    data: ApplicationDecision,
    db: DbSession,
    actor: DecisionActor,
) -> StudentApplicationResponse:
    """Approve as owner or department head; capacity checks cannot be bypassed."""
    return StudentApplicationResponse.model_validate(
        decide_application(db, actor, application_id, data, approve=True)
    )


@router.patch("/reservations/{application_id}/reject", response_model=StudentApplicationResponse)
def reject_reservation(
    application_id: int,
    data: ApplicationDecision,
    db: DbSession,
    actor: DecisionActor,
) -> StudentApplicationResponse:
    """Release a pending reservation and persist an in-app notification for its student."""
    return StudentApplicationResponse.model_validate(
        decide_application(db, actor, application_id, data, approve=False)
    )


@router.patch("/works/{assignment_id}/progress", response_model=AssignmentResponse)
def change_work_progress(
    assignment_id: int,
    data: AssignmentProgressUpdate,
    db: DbSession,
    actor: Supervisor,
) -> AssignmentResponse:
    """Update an owned work; admission to defense forces the completion percentage to 100."""
    return AssignmentResponse.model_validate(
        update_assignment_progress(db, actor, assignment_id, data)
    )


@router.patch("/supervisors/{supervisor_id}/limit", response_model=LimitUpdateResponse)
def change_supervisor_limit(
    supervisor_id: int,
    data: SupervisorLimitUpdate,
    db: DbSession,
    actor: Manager,
) -> LimitUpdateResponse:
    """Change a scoped supervisor limit and return recalculated departmental workload."""
    return update_limit(db, actor, supervisor_id, data.max_students)


@router.post("/assignments", response_model=AssignmentResponse, status_code=status.HTTP_201_CREATED)
def create_manual_assignment(
    data: ManualAssignmentCreate,
    db: DbSession,
    actor: Manager,
) -> AssignmentResponse:
    """Manually assign a free topic while preserving Application and Assignment separately."""
    return AssignmentResponse.model_validate(manually_assign(db, actor, data))


@router.post("/assignments/{assignment_id}/cancel", response_model=AssignmentResponse)
def cancel_work_assignment(
    assignment_id: int,
    data: AssignmentCancellation,
    db: DbSession,
    actor: Manager,
) -> AssignmentResponse:
    """Cancel a manager-scoped active assignment with an audited explanation."""
    return AssignmentResponse.model_validate(
        cancel_assignment(db, actor, assignment_id, data.comment)
    )


@router.patch("/notifications/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int, db: DbSession, actor: CurrentUser
) -> NotificationResponse:
    row = directories.mark_notification_read(db, actor.id, notification_id)
    return NotificationResponse.model_validate(row)


@router.get("/notifications", response_model=list[NotificationResponse])
def my_notifications(
    db: DbSession,
    actor: CurrentUser,
    offset: Offset = 0,
    limit: Limit = 50,
) -> list[NotificationResponse]:
    """List only this recipient's persisted notifications."""
    return [
        NotificationResponse.model_validate(row)
        for row in directories.recipient_notifications(db, actor.id, offset, limit)
    ]


@router.get("/supervisor/group-scope", response_model=SupervisorGroupScopeResponse)
def get_supervisor_group_scope(
    db: DbSession, actor: Supervisor
) -> SupervisorGroupScopeResponse:
    """Read the group scope used for supervisor notifications."""
    return SupervisorGroupScopeResponse.model_validate(supervisor_group_scope(db, actor))


@router.put("/supervisor/group-scope", response_model=SupervisorGroupScopeResponse)
def put_supervisor_group_scope(
    data: SupervisorGroupScopeUpdate, db: DbSession, actor: Supervisor
) -> SupervisorGroupScopeResponse:
    """Set selected groups; an empty list restores department-wide notifications."""
    return SupervisorGroupScopeResponse.model_validate(
        update_supervisor_group_scope(db, actor, data.group_ids)
    )


@router.post(
    "/assignments/{assignment_id}/revoke-admission",
    response_model=AssignmentDetail,
    responses={
        403: {"description": "Insufficient role or another department"},
        404: {"description": "Assignment not found"},
        409: {"description": "Assignment is not an admitted active work"},
    },
)
def revoke_work_admission(
    assignment_id: int, data: AdmissionRevocation, db: DbSession, actor: Manager
) -> AssignmentDetail:
    """Revoke admission in the manager's scope with a mandatory audited explanation."""
    return AssignmentDetail.model_validate(revoke_admission(db, actor, assignment_id, data.comment))


@router.get(
    "/assignments/{assignment_id}/progress-history",
    response_model=list[ProgressHistoryEntry],
    responses={404: {"description": "Assignment not found or outside the caller's scope"}},
)
def read_progress_history(
    assignment_id: int, db: DbSession, actor: CurrentUser
) -> list[ProgressHistoryEntry]:
    """Read the saved timeline as owner, student, department head or administrator."""
    return assignment_progress_history(db, actor, assignment_id)


@router.get("/works/me", response_model=list[AssignmentDetail])
def my_works(
    db: DbSession,
    actor: Annotated[User, Depends(require_roles(UserRole.STUDENT))],
    offset: Offset = 0,
    limit: Limit = 50,
) -> list[AssignmentDetail]:
    """Read the current student's assignments and progress."""
    return student_assignments(db, actor, offset, limit)


@router.get("/study-groups", response_model=list[StudyGroupResponse])
def study_groups(
    db: DbSession,
    actor: CurrentUser,
    offset: Offset = 0,
    limit: Limit = 50,
) -> list[StudyGroupResponse]:
    """Read group IDs used when an administrator creates a student."""
    return [
        StudyGroupResponse.model_validate(row)
        for row in directories.study_groups(db, offset, limit)
    ]


@router.get("/academic-periods", response_model=list[PeriodResponse])
def academic_periods(
    db: DbSession,
    actor: CurrentUser,
    offset: Offset = 0,
    limit: Limit = 50,
) -> list[PeriodResponse]:
    """Read period IDs used when a supervisor proposes a topic."""
    return [
        PeriodResponse.model_validate(row)
        for row in directories.academic_periods(db, offset, limit)
    ]
