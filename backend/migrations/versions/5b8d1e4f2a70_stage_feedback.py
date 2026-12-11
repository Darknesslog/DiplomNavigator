"""Add private stage feedback, edit history and low-rating signals."""

import sqlalchemy as sa
from alembic import op

revision = "5b8d1e4f2a70"
down_revision = "4a7c9e2b1d60"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "assignment_stage_feedback",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "stage_progress_id",
            sa.BigInteger(),
            sa.ForeignKey("assignment_stage_progress.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "author_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "recipient_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("author_role", sa.String(length=16), nullable=False),
        sa.Column("rating", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        sa.CheckConstraint("author_role IN ('student', 'nauchruk')", name="author_role_valid"),
        sa.UniqueConstraint("stage_progress_id", "author_user_id", name="stage_author_unique"),
        comment="Обратная связь участников по этапам",
    )
    op.create_index(
        "ix_assignment_stage_feedback_stage_rating",
        "assignment_stage_feedback",
        ["stage_progress_id", "rating"],
    )
    op.create_table(
        "assignment_stage_feedback_history",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "feedback_id",
            sa.BigInteger(),
            sa.ForeignKey("assignment_stage_feedback.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "changed_by_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "changed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("previous_rating", sa.SmallInteger(), nullable=True),
        sa.Column("previous_comment", sa.Text(), nullable=True),
        sa.Column("rating", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        sa.CheckConstraint(
            "previous_rating IS NULL OR previous_rating BETWEEN 1 AND 5",
            name="previous_rating_range",
        ),
        comment="История отправки и редактирования обратной связи",
    )
    op.create_index(
        "ix_assignment_stage_feedback_history_feedback_changed",
        "assignment_stage_feedback_history",
        ["feedback_id", "changed_at"],
    )
    op.add_column(
        "attention_signals",
        sa.Column(
            "source_feedback_id",
            sa.BigInteger(),
            sa.ForeignKey("assignment_stage_feedback.id", ondelete="RESTRICT"),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("attention_signals", "source_feedback_id")
    op.drop_index(
        "ix_assignment_stage_feedback_history_feedback_changed",
        table_name="assignment_stage_feedback_history",
    )
    op.drop_table("assignment_stage_feedback_history")
    op.drop_index(
        "ix_assignment_stage_feedback_stage_rating", table_name="assignment_stage_feedback"
    )
    op.drop_table("assignment_stage_feedback")
