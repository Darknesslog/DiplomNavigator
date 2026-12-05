"""add configurable thesis stages

Revision ID: c0d820552090
Revises: 1e0d1fb250d5
Create Date: 2026-12-05 17:37:39.459314

"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Идентификаторы ревизии, используемые Alembic.
revision: str = "c0d820552090"
down_revision: str | None = "1e0d1fb250d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "topic_stages",
        sa.Column("id", sa.BigInteger(), sa.Identity(), nullable=False),
        sa.Column("topic_id", sa.BigInteger(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_by_user_id", sa.BigInteger(), nullable=True),
        sa.Column("created_by_user_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("position >= 0", name="position_nonnegative"),
        sa.ForeignKeyConstraint(["archived_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_topic_stages"),
        comment="Настраиваемые этапы плана темы",
    )
    op.create_index(
        "ix_topic_stages_topic_active_position",
        "topic_stages",
        ["topic_id", "archived_at", "position"],
    )
    op.create_table(
        "topic_stage_history",
        sa.Column("id", sa.BigInteger(), sa.Identity(), nullable=False),
        sa.Column("topic_stage_id", sa.BigInteger(), nullable=False),
        sa.Column("action", sa.String(length=16), nullable=False),
        sa.Column("changed_by_user_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "changed_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("before_data", sa.JSON(), nullable=True),
        sa.Column("after_data", sa.JSON(), nullable=True),
        sa.CheckConstraint(
            "action IN ('created', 'updated', 'archived')",
            name="action_valid",
        ),
        sa.ForeignKeyConstraint(["changed_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["topic_stage_id"], ["topic_stages.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_topic_stage_history"),
        comment="История изменений этапов темы",
    )
    op.create_index(
        "ix_topic_stage_history_stage_changed",
        "topic_stage_history",
        ["topic_stage_id", "changed_at"],
    )
    op.create_table(
        "assignment_stage_progress",
        sa.Column("id", sa.BigInteger(), sa.Identity(), nullable=False),
        sa.Column("assignment_id", sa.BigInteger(), nullable=False),
        sa.Column("topic_stage_id", sa.BigInteger(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_included", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_by_user_id", sa.BigInteger(), nullable=True),
        sa.Column("completion_comment", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["assignment_id"], ["assignments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["completed_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["topic_stage_id"], ["topic_stages.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_assignment_stage_progress"),
        comment="Индивидуальное выполнение этапов ВКР",
    )
    op.create_index(
        "uq_assignment_stage_progress_assignment_stage",
        "assignment_stage_progress",
        ["assignment_id", "topic_stage_id"],
        unique=True,
    )
    op.create_index(
        "ix_assignment_stage_progress_assignment_included",
        "assignment_stage_progress",
        ["assignment_id", "is_included"],
    )
    op.create_table(
        "assignment_stage_submissions",
        sa.Column("id", sa.BigInteger(), sa.Identity(), nullable=False),
        sa.Column("stage_progress_id", sa.BigInteger(), nullable=False),
        sa.Column("submitted_by_user_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["stage_progress_id"],
            ["assignment_stage_progress.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["submitted_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name="pk_assignment_stage_submissions"),
        comment="События отправки работы по этапам",
    )
    op.create_index(
        "ix_assignment_stage_submissions_progress_submitted",
        "assignment_stage_submissions",
        ["stage_progress_id", "submitted_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_assignment_stage_submissions_progress_submitted",
        table_name="assignment_stage_submissions",
    )
    op.drop_table("assignment_stage_submissions")
    op.drop_index(
        "ix_assignment_stage_progress_assignment_included",
        table_name="assignment_stage_progress",
    )
    op.drop_index(
        "uq_assignment_stage_progress_assignment_stage",
        table_name="assignment_stage_progress",
    )
    op.drop_table("assignment_stage_progress")
    op.drop_index(
        "ix_topic_stage_history_stage_changed",
        table_name="topic_stage_history",
    )
    op.drop_table("topic_stage_history")
    op.drop_index(
        "ix_topic_stages_topic_active_position",
        table_name="topic_stages",
    )
    op.drop_table("topic_stages")
