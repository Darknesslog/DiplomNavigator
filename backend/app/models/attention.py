"""Student activity events and persistent attention-signal incidents."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.models.base import Base, IdMixin, TimestampMixin


class StudentActivityEvent(IdMixin, Base):
    """A meaningful student action; ordinary reads and polling are not recorded."""

    __tablename__ = "student_activity_events"
    __table_args__ = (
        Index("ix_student_activity_events_student_occurred", "student_id", "occurred_at"),
        {"comment": "События значимой активности студентов"},
    )

    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), nullable=False
    )
    activity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    assignment_id: Mapped[int | None] = mapped_column(
        ForeignKey("assignments.id", ondelete="SET NULL"), nullable=True
    )
    stage_progress_id: Mapped[int | None] = mapped_column(
        ForeignKey("assignment_stage_progress.id", ondelete="SET NULL"), nullable=True
    )


class AttentionSignal(IdMixin, TimestampMixin, Base):
    """One durable alert instance, including its resolution history."""

    __tablename__ = "attention_signals"
    __table_args__ = (
        UniqueConstraint("event_key"),
        CheckConstraint("status IN ('open', 'resolved')", name="status_valid"),
        Index("ix_attention_signals_progress_status", "stage_progress_id", "status"),
        {"comment": "Сигналы внимания и история их рассмотрения"},
    )

    stage_progress_id: Mapped[int] = mapped_column(
        ForeignKey("assignment_stage_progress.id", ondelete="RESTRICT"), nullable=False
    )
    source_feedback_id: Mapped[int | None] = mapped_column(
        ForeignKey("assignment_stage_feedback.id", ondelete="RESTRICT"), nullable=True
    )
    event_key: Mapped[str] = mapped_column(String(220), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(String(32), nullable=False)
    triggered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    due_at_snapshot: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    activity_at_detection: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    status: Mapped[str] = mapped_column(String(16), nullable=False, server_default=text("'open'"))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    resolution_comment: Mapped[str | None] = mapped_column(Text)
    resolution_type: Mapped[str | None] = mapped_column(String(32))
