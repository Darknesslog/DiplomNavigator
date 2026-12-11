"""Configurable topic stages and per-assignment review records."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, TimestampMixin

if TYPE_CHECKING:
    from backend.app.models.accounts import User
    from backend.app.models.topic import Topic
    from backend.app.models.workflow import Assignment


class TopicStage(IdMixin, TimestampMixin, Base):
    """A topic's editable stage-plan item; its values are domain data, not code constants."""

    __tablename__ = "topic_stages"
    __table_args__ = (
        CheckConstraint("position >= 0", name="position_nonnegative"),
        Index("ix_topic_stages_topic_active_position", "topic_id", "archived_at", "position"),
        {"comment": "Настраиваемые этапы плана темы"},
    )

    topic_id: Mapped[int] = mapped_column(
        ForeignKey("topics.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )

    topic: Mapped[Topic] = relationship(back_populates="stages")
    archived_by: Mapped[User | None] = relationship(foreign_keys=[archived_by_user_id])
    assignment_progress: Mapped[list[AssignmentStageProgress]] = relationship(
        back_populates="topic_stage"
    )
    history: Mapped[list[TopicStageHistory]] = relationship(
        back_populates="topic_stage",
        cascade="all, delete-orphan",
        order_by=lambda: (TopicStageHistory.changed_at, TopicStageHistory.id),
    )


class TopicStageHistory(IdMixin, Base):
    """Append-only record of topic stage creation, edits and archival."""

    __tablename__ = "topic_stage_history"
    __table_args__ = (
        CheckConstraint("action IN ('created', 'updated', 'archived')", name="action_valid"),
        Index("ix_topic_stage_history_stage_changed", "topic_stage_id", "changed_at"),
        {"comment": "История изменений этапов темы"},
    )

    topic_stage_id: Mapped[int] = mapped_column(
        ForeignKey("topic_stages.id", ondelete="CASCADE"), nullable=False
    )
    action: Mapped[str] = mapped_column(String(16), nullable=False)
    changed_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    before_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    after_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    topic_stage: Mapped[TopicStage] = relationship(back_populates="history")
    changed_by: Mapped[User] = relationship(foreign_keys=[changed_by_user_id])


class AssignmentStageProgress(IdMixin, TimestampMixin, Base):
    """One student's snapshot and completion state for a topic stage."""

    __tablename__ = "assignment_stage_progress"
    __table_args__ = (
        Index(
            "uq_assignment_stage_progress_assignment_stage",
            "assignment_id",
            "topic_stage_id",
            unique=True,
        ),
        Index("ix_assignment_stage_progress_assignment_included", "assignment_id", "is_included"),
        {"comment": "Индивидуальное выполнение этапов ВКР"},
    )

    assignment_id: Mapped[int] = mapped_column(
        ForeignKey("assignments.id", ondelete="CASCADE"), nullable=False
    )
    topic_stage_id: Mapped[int] = mapped_column(
        ForeignKey("topic_stages.id", ondelete="RESTRICT"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    individual_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_included: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    completion_comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    assignment: Mapped[Assignment] = relationship(back_populates="stage_progress")
    topic_stage: Mapped[TopicStage] = relationship(back_populates="assignment_progress")
    completed_by: Mapped[User | None] = relationship(foreign_keys=[completed_by_user_id])
    submissions: Mapped[list[AssignmentStageSubmission]] = relationship(
        back_populates="stage_progress",
        cascade="all, delete-orphan",
        order_by=lambda: (AssignmentStageSubmission.submitted_at, AssignmentStageSubmission.id),
    )


class AssignmentStageSubmission(IdMixin, Base):
    """A persisted student submission event; file storage can be added independently."""

    __tablename__ = "assignment_stage_submissions"
    __table_args__ = (
        Index(
            "ix_assignment_stage_submissions_progress_submitted",
            "stage_progress_id",
            "submitted_at",
        ),
        {"comment": "События отправки работы по этапам"},
    )

    stage_progress_id: Mapped[int] = mapped_column(
        ForeignKey("assignment_stage_progress.id", ondelete="CASCADE"), nullable=False
    )
    submitted_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    received_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )

    stage_progress: Mapped[AssignmentStageProgress] = relationship(back_populates="submissions")
    submitted_by: Mapped[User] = relationship(foreign_keys=[submitted_by_user_id])
