"""Pydantic contracts for graduation-work topics."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

from backend.app.models.enums import TopicArchiveReason, TopicSource, TopicStatus
from backend.app.schemas.presentation import TOPIC_LABELS
from backend.app.schemas.stages import TopicStageCreate


class TopicCreate(BaseModel):
    """Fields used to create a topic; ownership is checked by the service."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    period_id: int = Field(gt=0)
    supervisor_id: int | None = Field(default=None, gt=0)
    department_id: int | None = Field(default=None, gt=0)
    title: str = Field(min_length=1, max_length=500)
    description: str = Field(min_length=1, max_length=2000)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    program_code: str | None = Field(default=None, pattern=r"^\d{2}\.\d{2}\.\d{2}$")
    source: TopicSource = TopicSource.TEACHER
    company_name: str | None = Field(default=None, max_length=200)
    proposed_by_student_id: int | None = Field(default=None, gt=0)
    max_students: int = Field(default=1, ge=1, le=32767)
    increase_supervisor_limit: bool = False
    stages: list[TopicStageCreate] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_company_source(self) -> "TopicCreate":
        """A company name is meaningful only for company-proposed topics."""
        if self.source == TopicSource.COMPANY and not self.company_name:
            raise ValueError("company_name is required for company topics")
        if self.source != TopicSource.COMPANY and self.company_name is not None:
            raise ValueError("company_name is allowed only for company topics")
        if self.source == TopicSource.STUDENT and self.proposed_by_student_id is None:
            raise ValueError("proposed_by_student_id is required for student topics")
        if self.source != TopicSource.STUDENT and self.proposed_by_student_id is not None:
            raise ValueError("proposed_by_student_id is allowed only for student topics")
        return self


class TopicStatusUpdate(BaseModel):
    """A moderation status transition."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    status: TopicStatus
    comment: str | None = Field(default=None, min_length=1, max_length=2000)

    @model_validator(mode="after")
    def require_comment_for_changes(self) -> "TopicStatusUpdate":
        if self.status == TopicStatus.CHANGES_REQUESTED and not self.comment:
            raise ValueError("A comment is required when returning a topic for changes")
        return self


class TopicUpdate(BaseModel):
    """Fields a supervisor may edit after a moderator requests changes."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = Field(default=None, min_length=1, max_length=2000)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    program_code: str | None = Field(default=None, pattern=r"^\d{2}\.\d{2}\.\d{2}$")

    @model_validator(mode="after")
    def require_edit(self) -> "TopicUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        if any(
            getattr(self, field) is None
            for field in ("title", "description")
            if field in self.model_fields_set
        ):
            raise ValueError("Title, description, and capacity cannot be null")
        return self


class TopicCapacityUpdate(BaseModel):
    """New topic capacity, optionally coupled to an approved limit increase."""

    model_config = ConfigDict(extra="forbid")

    max_students: int = Field(ge=1, le=32767)
    increase_supervisor_limit: bool = False
    assignment_ids_to_cancel: list[int] = Field(default_factory=list)
    cancellation_comment: str | None = Field(default=None, min_length=1, max_length=2000)

    @model_validator(mode="after")
    def validate_cancellations(self) -> "TopicCapacityUpdate":
        if any(assignment_id <= 0 for assignment_id in self.assignment_ids_to_cancel):
            raise ValueError("Assignment IDs must be positive")
        if len(set(self.assignment_ids_to_cancel)) != len(self.assignment_ids_to_cancel):
            raise ValueError("Duplicate assignment IDs are not allowed")
        if self.assignment_ids_to_cancel and not self.cancellation_comment:
            raise ValueError("A comment is required when cancelling assignments")
        return self


class TopicResponse(BaseModel):
    """Public topic representation."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    period_id: int
    supervisor_id: int
    department_id: int | None
    created_by_user_id: int
    proposed_by_student_id: int | None
    title: str
    description: str
    max_students: int
    category: str | None = None
    program_code: str | None = None
    status: TopicStatus
    source: TopicSource
    company_name: str | None
    published_at: datetime | None
    archived_at: datetime | None
    archive_reason: TopicArchiveReason | None
    last_moderation_comment: str | None
    created_at: datetime
    updated_at: datetime
    is_reserved: bool = Field(
        description="Свободных мест на теме не осталось."
    )
    active_assignment_count: int
    available_places: int
    planned_supervisor_load: int
    supervisor_max_students: int
    planned_load_exceeds_limit: bool

    @computed_field
    @property
    def status_label(self) -> str:
        """Display a localized label while preserving the existing status enum."""
        if (
            self.status == TopicStatus.ARCHIVED
            and self.archive_reason == TopicArchiveReason.COMPLETED
        ):
            return "В архиве (завершена)"
        if self.status == TopicStatus.PUBLISHED and self.is_reserved:
            return "Занята"
        return TOPIC_LABELS[self.status]

    @computed_field
    @property
    def source_label(self) -> str:
        """Display the origin of the topic for catalog users."""
        if self.source == TopicSource.COMPANY:
            return "Тема от партнера"
        if self.source == TopicSource.STUDENT:
            return "Тема от студента"
        return "Тема от научного руководителя"
