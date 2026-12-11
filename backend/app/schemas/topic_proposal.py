"""HTTP contracts for student topic proposals and team invitations."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app.models.enums import TopicProposalInvitationStatus, TopicProposalStatus


class TopicProposalCreate(BaseModel):
    """Student-submitted topic details and proposed classmates."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    period_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=500)
    description: str = Field(min_length=1, max_length=2000)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    max_students: int = Field(default=1, ge=1, le=32767)
    preferred_supervisor_id: int | None = Field(default=None, gt=0)
    student_motivation: str | None = Field(default=None, max_length=5000)
    teammate_student_ids: list[int] = Field(default_factory=list, max_length=32766)

    @model_validator(mode="after")
    def validate_teammates_fit_capacity(self) -> "TopicProposalCreate":
        if any(student_id <= 0 for student_id in self.teammate_student_ids):
            raise ValueError("Student IDs must be positive")
        if len(set(self.teammate_student_ids)) != len(self.teammate_student_ids):
            raise ValueError("Duplicate teammates are not allowed")
        if len(self.teammate_student_ids) + 1 > self.max_students:
            raise ValueError("The team does not fit the requested topic capacity")
        return self


class TopicProposalDecision(BaseModel):
    """Department decision and the final supervisor selection."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    approve: bool
    supervisor_id: int | None = Field(default=None, gt=0)
    comment: str | None = Field(default=None, max_length=2000)
    increase_supervisor_limit: bool = False

    @model_validator(mode="after")
    def validate_decision_fields(self) -> "TopicProposalDecision":
        if self.approve and self.supervisor_id is None:
            raise ValueError("supervisor_id is required when approving a proposal")
        if not self.approve and not (self.comment and self.comment.strip()):
            raise ValueError("A rejection reason is required")
        if not self.approve and self.increase_supervisor_limit:
            raise ValueError("The supervisor limit can only be raised when approving")
        return self


class TopicProposalInvitationDecision(BaseModel):
    """Explicit accept/decline action from an invited student."""

    model_config = ConfigDict(extra="forbid")

    accepted: bool


class TopicProposalCandidate(BaseModel):
    student_id: int
    full_name: str
    group_name: str


class TopicProposalSupervisorOption(BaseModel):
    supervisor_id: int
    full_name: str
    academic_degree: str | None
    position: str | None


class TopicProposalPeriodOption(BaseModel):
    period_id: int
    name: str


class TopicProposalOptions(BaseModel):
    periods: list[TopicProposalPeriodOption]
    supervisors: list[TopicProposalSupervisorOption]
    classmates: list[TopicProposalCandidate]


class TopicProposalParticipantResponse(BaseModel):
    student_id: int
    full_name: str
    group_name: str
    status: TopicProposalInvitationStatus
    responded_at: datetime | None


class TopicProposalHistoryResponse(BaseModel):
    action: str
    changed_by_name: str | None
    comment: str | None
    created_at: datetime


class TopicProposalResponse(BaseModel):
    id: int
    student_id: int
    student_name: str
    student_group: str
    period_id: int
    program_code: str | None
    preferred_supervisor_id: int | None
    preferred_supervisor_name: str | None
    title: str
    description: str
    category: str | None
    student_motivation: str | None
    max_students: int
    status: TopicProposalStatus
    created_at: datetime
    decided_at: datetime | None
    decision_comment: str | None
    topic_id: int | None
    participants: list[TopicProposalParticipantResponse]
    history: list[TopicProposalHistoryResponse]


class TopicProposalInvitationResponse(BaseModel):
    invitation_id: int
    proposal_id: int
    proposer_name: str
    proposer_group: str
    title: str
    description: str
    student_motivation: str | None
    max_students: int
    proposal_status: TopicProposalStatus
    invitation_status: TopicProposalInvitationStatus
    created_at: datetime
    responded_at: datetime | None
    decision_comment: str | None
