"""Topic creation, listing, and department moderation endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from backend.app.dependencies import CurrentUser, DbSession, require_roles
from backend.app.models import Topic, TopicStatus, User, UserRole
from backend.app.schemas.application import ApplicationCreate, StudentApplicationResponse
from backend.app.schemas.management import (
    TopicDeletionDecision,
    TopicDeletionRequestCreate,
    TopicDeletionRequestResponse,
)
from backend.app.schemas.topic import (
    TopicCapacityUpdate,
    TopicCreate,
    TopicResponse,
    TopicStatusUpdate,
    TopicUpdate,
)
from backend.app.services.application import create_application
from backend.app.services.topic import (
    create_topic,
    get_topic,
    list_visible_topics,
    moderate_topic,
    resubmit_returned_topic,
    update_returned_topic,
    update_topic_capacity,
)
from backend.app.services.topic_deletion import (
    create_topic_deletion_request,
    decide_topic_deletion_request,
    topic_deletion_requests,
)

router = APIRouter(prefix="/topics", tags=["topics"])
TopicManager = Annotated[
    User, Depends(require_roles(UserRole.ADMIN, UserRole.NAUCHRUK, UserRole.ZAVKAF))
]
Student = Annotated[User, Depends(require_roles(UserRole.STUDENT))]
Moderator = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF))]
DeletionReviewer = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF))]
DeletionViewer = Annotated[
    User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF, UserRole.NAUCHRUK))
]


@router.post("", response_model=TopicResponse, status_code=status.HTTP_201_CREATED)
def create(data: TopicCreate, db: DbSession, actor: TopicManager) -> Topic:
    """Create an owned topic; department-head company topics are published immediately."""
    return create_topic(db, data, actor)


@router.get("", response_model=list[TopicResponse])
def list_topics(
    db: DbSession,
    actor: CurrentUser,
    topic_status: Annotated[TopicStatus | None, Query(alias="status")] = None,
    period_id: Annotated[int | None, Query(gt=0)] = None,
    department_id: Annotated[int | None, Query(gt=0)] = None,
    supervisor_id: Annotated[int | None, Query(gt=0)] = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[TopicResponse]:
    """List only topics visible to the authenticated role."""
    return list_visible_topics(
        db, actor, topic_status, period_id, department_id, supervisor_id, offset, limit
    )


@router.post(
    "/{topic_id}/applications",
    response_model=StudentApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def apply_for_topic(
    topic_id: int, data: ApplicationCreate, db: DbSession, actor: Student
) -> StudentApplicationResponse:
    """Submit a pending topic application for the authenticated student."""
    return create_application(db, actor, topic_id, data)


@router.patch("/{topic_id}/status", response_model=TopicResponse)
def update_status(
    topic_id: int, data: TopicStatusUpdate, db: DbSession, actor: Moderator
) -> TopicResponse:
    """Moderate a topic in the moderator's department."""
    return moderate_topic(db, actor, topic_id, data)


@router.patch("/{topic_id}", response_model=TopicResponse)
def edit_returned_topic(
    topic_id: int, data: TopicUpdate, db: DbSession, actor: TopicManager
) -> TopicResponse:
    """Edit a topic explicitly returned by the department for changes."""
    return update_returned_topic(db, actor, topic_id, data)


@router.post("/{topic_id}/submit", response_model=TopicResponse)
def submit_returned_topic(
    topic_id: int, db: DbSession, actor: TopicManager
) -> TopicResponse:
    """Resubmit an edited topic to the department moderation queue."""
    return resubmit_returned_topic(db, actor, topic_id)


@router.patch("/{topic_id}/capacity", response_model=TopicResponse)
def change_topic_capacity(
    topic_id: int,
    data: TopicCapacityUpdate,
    db: DbSession,
    actor: TopicManager,
) -> TopicResponse:
    """Change available seats without silently invalidating active assignments."""
    return update_topic_capacity(db, actor, topic_id, data)


@router.post(
    "/{topic_id}/deletion-requests",
    response_model=TopicDeletionRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def request_deletion(
    topic_id: int,
    data: TopicDeletionRequestCreate,
    db: DbSession,
    actor: Annotated[User, Depends(require_roles(UserRole.NAUCHRUK))],
) -> TopicDeletionRequestResponse:
    """Ask the department head to archive one of the supervisor's topics."""
    return TopicDeletionRequestResponse.model_validate(
        create_topic_deletion_request(db, actor, topic_id, data.reason)
    )


@router.get("/deletion-requests", response_model=list[TopicDeletionRequestResponse])
def list_deletion_requests(
    db: DbSession,
    actor: DeletionViewer,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[TopicDeletionRequestResponse]:
    """List deletion requests within the caller's ownership or department scope."""
    return [
        TopicDeletionRequestResponse.model_validate(row)
        for row in topic_deletion_requests(db, actor, offset, limit)
    ]


@router.patch(
    "/deletion-requests/{request_id}/approve",
    response_model=TopicDeletionRequestResponse,
)
def approve_deletion_request(
    request_id: int,
    data: TopicDeletionDecision,
    db: DbSession,
    actor: DeletionReviewer,
) -> TopicDeletionRequestResponse:
    """Approve a topic deletion request and archive the topic."""
    return TopicDeletionRequestResponse.model_validate(
        decide_topic_deletion_request(db, actor, request_id, data.comment, approve=True)
    )


@router.patch(
    "/deletion-requests/{request_id}/reject",
    response_model=TopicDeletionRequestResponse,
)
def reject_deletion_request(
    request_id: int,
    data: TopicDeletionDecision,
    db: DbSession,
    actor: DeletionReviewer,
) -> TopicDeletionRequestResponse:
    """Reject a topic deletion request without changing the topic."""
    return TopicDeletionRequestResponse.model_validate(
        decide_topic_deletion_request(db, actor, request_id, data.comment, approve=False)
    )


@router.get("/{topic_id}", response_model=TopicResponse)
def read_topic(topic_id: int, db: DbSession, actor: CurrentUser) -> TopicResponse:
    """Return one visible topic."""
    return get_topic(db, actor, topic_id)
