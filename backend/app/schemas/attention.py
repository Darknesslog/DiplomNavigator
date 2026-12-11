"""Contracts for department attention signals and their resolution."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AttentionSignalResolution(BaseModel):
    """A department head's explanation for resolving an attention incident."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    comment: str = Field(min_length=1, max_length=5000)


class AttentionSignalResponse(BaseModel):
    """A persisted deadline or inactivity incident with its resolution state."""

    id: int
    student_id: int
    student_name: str
    assignment_id: int
    topic_title: str
    stage_progress_id: int
    stage_title: str
    due_at: datetime
    kind: str
    reason: str
    triggered_at: datetime
    status: str
    resolved_at: datetime | None
    resolved_by_user_id: int | None
    resolution_comment: str | None
