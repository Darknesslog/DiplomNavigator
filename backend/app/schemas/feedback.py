"""Private participant feedback and department review contracts."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StageFeedbackWrite(BaseModel):
    """A participant's rating and optional long-form feedback."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=5000)


class MyStageFeedback(BaseModel):
    """Only the current author's feedback, never the received feedback."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    rating: int
    comment: str | None
    created_at: datetime
    updated_at: datetime


class FeedbackHistoryEntry(BaseModel):
    """One immutable version of a participant's feedback."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    changed_by_user_id: int
    changed_at: datetime
    previous_rating: int | None
    previous_comment: str | None
    rating: int
    comment: str | None


class DepartmentFeedbackItem(BaseModel):
    """Feedback and edit history visible only to the scoped department head."""

    id: int
    author_role: Literal["student", "nauchruk"]
    author_name: str
    recipient_name: str
    student_name: str
    supervisor_name: str
    topic_title: str
    stage_title: str
    rating: int
    comment: str | None
    created_at: datetime
    updated_at: datetime
    history: list[FeedbackHistoryEntry]
