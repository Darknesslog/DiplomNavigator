"""Private per-stage feedback and its append-only edit history."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin


class AssignmentStageFeedback(IdMixin, Base):
    """The latest feedback from one participant about the other on one stage."""

    __tablename__ = "assignment_stage_feedback"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        CheckConstraint("author_role IN ('student', 'nauchruk')", name="author_role_valid"),
        UniqueConstraint("stage_progress_id", "author_user_id", name="stage_author_unique"),
        Index("ix_assignment_stage_feedback_stage_rating", "stage_progress_id", "rating"),
        {"comment": "Обратная связь участников по этапам"},
    )

    stage_progress_id: Mapped[int] = mapped_column(
        ForeignKey("assignment_stage_progress.id", ondelete="RESTRICT"), nullable=False
    )
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    recipient_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    author_role: Mapped[str] = mapped_column(String(16), nullable=False)
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    history: Mapped[list[AssignmentStageFeedbackHistory]] = relationship(
        back_populates="feedback",
        cascade="all, delete-orphan",
        order_by=lambda: (
            AssignmentStageFeedbackHistory.changed_at,
            AssignmentStageFeedbackHistory.id,
        ),
    )


class AssignmentStageFeedbackHistory(IdMixin, Base):
    """Immutable snapshot of feedback creation or revision."""

    __tablename__ = "assignment_stage_feedback_history"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        CheckConstraint(
            "previous_rating IS NULL OR previous_rating BETWEEN 1 AND 5",
            name="previous_rating_range",
        ),
        Index("ix_assignment_stage_feedback_history_feedback_changed", "feedback_id", "changed_at"),
        {"comment": "История отправки и редактирования обратной связи"},
    )

    feedback_id: Mapped[int] = mapped_column(
        ForeignKey("assignment_stage_feedback.id", ondelete="CASCADE"), nullable=False
    )
    changed_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    previous_rating: Mapped[int | None] = mapped_column(SmallInteger)
    previous_comment: Mapped[str | None] = mapped_column(Text)
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text)

    feedback: Mapped[AssignmentStageFeedback] = relationship(back_populates="history")
