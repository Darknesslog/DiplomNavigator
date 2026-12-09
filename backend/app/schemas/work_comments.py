from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class WorkCommentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    body: str = Field(min_length=1)


class WorkCommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    assignment_id: int
    author_id: int
    created_at: datetime
    body: str


class WorkCommentStatus(BaseModel):
    has_comments: bool
