"""Department management inputs and notification output contracts."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from backend.app.models.enums import TopicDeletionRequestStatus
from backend.app.schemas.dashboard import SupervisorWorkload


class SupervisorLimitUpdate(BaseModel):
    """New per-supervisor limit; existing active assignments cannot be invalidated."""

    model_config = ConfigDict(extra="forbid")
    max_students: int = Field(ge=1, le=32767)


class LimitUpdateResponse(BaseModel):
    """Updated supervisor and freshly calculated workload of the entire department."""

    supervisor: SupervisorWorkload
    department_workload: list[SupervisorWorkload]


class ManualAssignmentCreate(BaseModel):
    """Assign a free published topic without bypassing capacity or department checks."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    student_id: int = Field(gt=0)
    topic_id: int = Field(gt=0)
    comment: str = Field(min_length=1, max_length=2000)
    increase_supervisor_limit: bool = False


class AssignmentCancellation(BaseModel):
    """Audited explanation for a manager-initiated assignment cancellation."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    comment: str = Field(min_length=1, max_length=2000)


class SupervisorGroupScopeUpdate(BaseModel):
    """Selected student groups; an empty selection means all department groups."""

    model_config = ConfigDict(extra="forbid")
    group_ids: list[int] = Field(default_factory=list)


class SupervisorGroupScopeResponse(BaseModel):
    """Current notification scope for a supervisor."""

    group_ids: list[int]
    all_department_groups: bool


class TopicDeletionRequestCreate(BaseModel):
    """Reason submitted by a supervisor when requesting topic removal."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reason: str | None = Field(default=None, max_length=2000)


class TopicDeletionDecision(BaseModel):
    """Optional head/admin comment attached to a deletion decision."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    comment: str | None = Field(default=None, max_length=2000)


class TopicDeletionRequestResponse(BaseModel):
    """Topic deletion request and its current decision."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    topic_id: int
    requested_by_user_id: int
    status: TopicDeletionRequestStatus
    reason: str | None
    decided_by_user_id: int | None
    decided_at: datetime | None
    decision_comment: str | None
    created_at: datetime
    updated_at: datetime


class NotificationResponse(BaseModel):
    """Persisted in-app notification belonging to the authenticated recipient."""

    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: str
    title: str
    body: str | None
    payload: dict[str, Any] | None
    is_read: bool
    read_at: datetime | None
    created_at: datetime


class StudyGroupResponse(BaseModel):
    """Study-group directory for managed student creation."""

    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    faculty_id: int
    enrollment_year: int


class PeriodResponse(BaseModel):
    """Academic period identity needed when proposing a topic."""

    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    academic_year: int
