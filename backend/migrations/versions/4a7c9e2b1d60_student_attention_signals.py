"""Record meaningful student activity and department attention incidents."""

import sqlalchemy as sa
from alembic import op

revision = "4a7c9e2b1d60"
down_revision = "f81a32c97b04"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "student_activity_events",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "student_id",
            sa.BigInteger(),
            sa.ForeignKey("students.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("activity_type", sa.String(length=64), nullable=False),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "assignment_id",
            sa.BigInteger(),
            sa.ForeignKey("assignments.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "stage_progress_id",
            sa.BigInteger(),
            sa.ForeignKey("assignment_stage_progress.id", ondelete="SET NULL"),
            nullable=True,
        ),
        comment="События значимой активности студентов",
    )
    op.create_index(
        "ix_student_activity_events_student_occurred",
        "student_activity_events",
        ["student_id", "occurred_at"],
    )
    op.create_table(
        "attention_signals",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "stage_progress_id",
            sa.BigInteger(),
            sa.ForeignKey("assignment_stage_progress.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("event_key", sa.String(length=220), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("reason", sa.String(length=32), nullable=False),
        sa.Column("triggered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("due_at_snapshot", sa.DateTime(timezone=True), nullable=False),
        sa.Column("activity_at_detection", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=16), server_default=sa.text("'open'"), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "resolved_by_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("resolution_comment", sa.Text(), nullable=True),
        sa.Column("resolution_type", sa.String(length=32), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
            comment="Когда запись создана",
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
            comment="Когда запись последний раз менялась",
        ),
        sa.CheckConstraint("status IN ('open', 'resolved')", name="status_valid"),
        sa.UniqueConstraint("event_key", name="uq_attention_signals_event_key"),
        comment="Сигналы внимания и история их рассмотрения",
    )
    op.create_index(
        "ix_attention_signals_progress_status",
        "attention_signals",
        ["stage_progress_id", "status"],
    )


def downgrade() -> None:
    op.drop_index("ix_attention_signals_progress_status", table_name="attention_signals")
    op.drop_table("attention_signals")
    op.drop_index(
        "ix_student_activity_events_student_occurred", table_name="student_activity_events"
    )
    op.drop_table("student_activity_events")
