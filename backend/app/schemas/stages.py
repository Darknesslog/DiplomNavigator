"""HTTP contracts for topic stage plans and individual stage work."""

from datetime import datetime

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from backend.app.schemas.feedback import MyStageFeedback


class TopicStageCreate(BaseModel):
    """A configurable stage supplied as part of a topic or added later."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    due_at: AwareDatetime


class TopicStageUpdate(BaseModel):
    """Complete editable plan data for one active topic stage."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    due_at: AwareDatetime
    position: int = Field(ge=0)


class TopicStageResponse(BaseModel):
    """Active stage definition exposed to its topic participants."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_id: int
    title: str
    description: str | None
    position: int
    due_at: datetime
    created_at: datetime
    updated_at: datetime


class StageSubmissionCreate(BaseModel):
    """Submission metadata; binary file upload is a separate future capability."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    comment: str = Field(min_length=1, max_length=5000)


class IndividualDeadline(BaseModel):
    model_config = ConfigDict(extra="forbid")
    due_at: AwareDatetime


class StageAcceptance(BaseModel):
    """Optional supervisor comment when accepting a submitted stage."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    comment: str | None = Field(default=None, max_length=5000)


class StageSubmissionResponse(BaseModel):
    """Persisted submission event without exposing account internals."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    submitted_by_user_id: int
    submitted_at: datetime
    received_at: datetime | None
    received_by_user_id: int | None
    comment: str | None


class AssignmentStageResponse(BaseModel):
    """A student's snapshot, submission history and review state for one stage."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_stage_id: int
    title: str
    description: str | None
    position: int
    due_at: datetime
    is_included: bool
    completed_at: datetime | None
    completed_by_user_id: int | None
    completion_comment: str | None
    my_feedback: MyStageFeedback | None = None
    submissions: list[StageSubmissionResponse] = Field(default_factory=list)


class AssignmentStagesResponse(BaseModel):
    """Stage readiness and details for one assignment."""

    assignment_id: int
    stage_count: int = Field(ge=0)
    completed_stage_count: int = Field(ge=0)
    readiness_percent: float | None = Field(ge=0, le=100)
    stages: list[AssignmentStageResponse]
