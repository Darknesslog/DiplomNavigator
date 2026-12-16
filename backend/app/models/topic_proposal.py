"""Student-submitted topic proposals and invitations to join their teams."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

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

from backend.app.models.base import Base, IdMixin, TimestampMixin
from backend.app.models.enums import (
    TopicProposalInvitationStatus,
    TopicProposalStatus,
    db_enum,
)

if TYPE_CHECKING:
    from backend.app.models.accounts import Student, Teacher, User
    from backend.app.models.period import AcademicPeriod
    from backend.app.models.refs import Department
    from backend.app.models.topic import Topic


class TopicProposal(IdMixin, TimestampMixin, Base):
    """Student's proposal kept separate until a department head approves it."""

    __tablename__ = "topic_proposals"
    __table_args__ = (
        CheckConstraint("max_students > 0", name="topic_proposal_capacity_positive"),
        Index("ix_topic_proposals_department_status", "department_id", "status"),
    )

    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    period_id: Mapped[int] = mapped_column(
        ForeignKey("academic_periods.id", ondelete="RESTRICT"), nullable=False
    )
    department_id: Mapped[int] = mapped_column(
        ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    program_code: Mapped[str | None] = mapped_column(
        ForeignKey("academic_programs.code", ondelete="RESTRICT"), nullable=True, index=True
    )
    preferred_supervisor_id: Mapped[int | None] = mapped_column(
        ForeignKey("teachers.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    student_motivation: Mapped[str | None] = mapped_column(Text, nullable=True)
    max_students: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")
    status: Mapped[TopicProposalStatus] = mapped_column(
        db_enum(TopicProposalStatus, "topic_proposal_status", length=32),
        nullable=False,
        server_default="pending",
    )
    decided_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decision_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic_id: Mapped[int | None] = mapped_column(
        ForeignKey("topics.id", ondelete="SET NULL"), nullable=True, unique=True
    )

    student: Mapped[Student] = relationship(back_populates="topic_proposals")
    period: Mapped[AcademicPeriod] = relationship()
    department: Mapped[Department] = relationship()
    preferred_supervisor: Mapped[Teacher | None] = relationship()
    decided_by: Mapped[User | None] = relationship(foreign_keys=[decided_by_user_id])
    topic: Mapped[Topic | None] = relationship()
    invitations: Mapped[list[TopicProposalInvitation]] = relationship(
        back_populates="proposal",
        cascade="all, delete-orphan",
        order_by="TopicProposalInvitation.id",
    )
    history: Mapped[list[TopicProposalHistory]] = relationship(
        back_populates="proposal", cascade="all, delete-orphan", order_by="TopicProposalHistory.id"
    )


class TopicProposalInvitation(IdMixin, TimestampMixin, Base):
    """One explicit, auditable participation decision from an invited student."""

    __tablename__ = "topic_proposal_invitations"
    __table_args__ = (
        UniqueConstraint("proposal_id", "student_id", name="topic_proposal_invitee_unique"),
        Index("ix_topic_proposal_invitations_student_status", "student_id", "status"),
    )

    proposal_id: Mapped[int] = mapped_column(
        ForeignKey("topic_proposals.id", ondelete="CASCADE"), nullable=False
    )
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[TopicProposalInvitationStatus] = mapped_column(
        db_enum(TopicProposalInvitationStatus, "topic_proposal_invitation_status", length=16),
        nullable=False,
        server_default="pending",
    )
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    proposal: Mapped[TopicProposal] = relationship(back_populates="invitations")
    student: Mapped[Student] = relationship()


class TopicProposalHistory(IdMixin, Base):
    """Append-only record of proposal submission and department decisions."""

    __tablename__ = "topic_proposal_history"
    __table_args__ = (
        CheckConstraint(
            "action IN ('submitted', 'changes_requested', 'resubmitted', 'approved', 'rejected')",
            name="topic_proposal_history_action",
        ),
        Index("ix_topic_proposal_history_proposal_created", "proposal_id", "created_at"),
    )

    proposal_id: Mapped[int] = mapped_column(
        ForeignKey("topic_proposals.id", ondelete="CASCADE"), nullable=False
    )
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic_id: Mapped[int | None] = mapped_column(
        ForeignKey("topics.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    proposal: Mapped[TopicProposal] = relationship(back_populates="history")
    changed_by: Mapped[User | None] = relationship()
