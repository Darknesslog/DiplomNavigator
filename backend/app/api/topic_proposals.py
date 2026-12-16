"""Student topic proposal submission, invitations, and department decisions."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from backend.app.dependencies import DbSession, require_roles
from backend.app.models import TopicProposalStatus, User, UserRole
from backend.app.schemas.topic_proposal import (
    TopicProposalCreate,
    TopicProposalDecision,
    TopicProposalInvitationDecision,
    TopicProposalInvitationResponse,
    TopicProposalOptions,
    TopicProposalResponse,
    TopicProposalSupervisorOption,
    TopicProposalUpdate,
)
from backend.app.services.topic_proposals import (
    create_topic_proposal,
    decide_topic_proposal,
    list_topic_proposals,
    my_topic_proposals,
    respond_to_topic_proposal_invitation,
    resubmit_topic_proposal,
    topic_proposal_invitations,
    topic_proposal_options,
    topic_proposal_supervisors,
    update_topic_proposal,
)

router = APIRouter(prefix="/topic-proposals", tags=["topic proposals"])
Student = Annotated[User, Depends(require_roles(UserRole.STUDENT))]
Manager = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.ZAVKAF))]


@router.get("/options", response_model=TopicProposalOptions)
def proposal_options(db: DbSession, actor: Student) -> TopicProposalOptions:
    """Return proposal form choices scoped to the student's department and program."""
    return topic_proposal_options(db, actor)


@router.get("/me", response_model=list[TopicProposalResponse])
def my_proposals(db: DbSession, actor: Student) -> list[TopicProposalResponse]:
    """List proposals created by the authenticated student."""
    return my_topic_proposals(db, actor)


@router.get("/invitations", response_model=list[TopicProposalInvitationResponse])
def my_invitations(db: DbSession, actor: Student) -> list[TopicProposalInvitationResponse]:
    """List invitations addressed to the authenticated student."""
    return topic_proposal_invitations(db, actor)


@router.patch(
    "/invitations/{invitation_id}/decision",
    response_model=TopicProposalInvitationResponse,
)
def respond_to_invitation(
    invitation_id: int,
    data: TopicProposalInvitationDecision,
    db: DbSession,
    actor: Student,
) -> TopicProposalInvitationResponse:
    """Accept or decline an invitation; acceptance after approval also assigns the student."""
    return respond_to_topic_proposal_invitation(db, actor, invitation_id, data)


@router.post(
    "",
    response_model=TopicProposalResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_proposal(
    data: TopicProposalCreate, db: DbSession, actor: Student
) -> TopicProposalResponse:
    """Submit a topic proposal to the student's department head."""
    return create_topic_proposal(db, actor, data)


@router.get(
    "/{proposal_id}/supervisors",
    response_model=list[TopicProposalSupervisorOption],
)
def proposal_supervisors(
    proposal_id: int, db: DbSession, actor: Manager
) -> list[TopicProposalSupervisorOption]:
    """Return qualified supervisor choices within the reviewed proposal's department."""
    return topic_proposal_supervisors(db, actor, proposal_id)


@router.get("", response_model=list[TopicProposalResponse])
def proposals_for_department(
    db: DbSession,
    actor: Manager,
    proposal_status: Annotated[TopicProposalStatus | None, Query(alias="status")] = None,
) -> list[TopicProposalResponse]:
    """List proposals in the department head's scope."""
    return list_topic_proposals(db, actor, proposal_status)


@router.patch("/{proposal_id}", response_model=TopicProposalResponse)
def update_proposal(
    proposal_id: int,
    data: TopicProposalUpdate,
    db: DbSession,
    actor: Student,
) -> TopicProposalResponse:
    """Edit a student topic proposal while it is returned for changes."""
    return update_topic_proposal(db, actor, proposal_id, data)


@router.post("/{proposal_id}/submit", response_model=TopicProposalResponse)
def submit_proposal(
    proposal_id: int,
    db: DbSession,
    actor: Student,
) -> TopicProposalResponse:
    """Resubmit a revised topic proposal for department review."""
    return resubmit_topic_proposal(db, actor, proposal_id)


@router.patch("/{proposal_id}/decision", response_model=TopicProposalResponse)
def decide_proposal(
    proposal_id: int,
    data: TopicProposalDecision,
    db: DbSession,
    actor: Manager,
) -> TopicProposalResponse:
    """Approve into a published topic, request changes, or reject with a reason."""
    return decide_topic_proposal(db, actor, proposal_id, data)
