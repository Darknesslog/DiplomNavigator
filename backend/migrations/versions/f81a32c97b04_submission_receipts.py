"""Track the supervisor's receipt of each stage submission."""

import sqlalchemy as sa
from alembic import op

revision = "f81a32c97b04"
down_revision = "e3a9c5d7f201"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "assignment_stage_progress",
        sa.Column("individual_due_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "assignment_stage_submissions", sa.Column("received_at", sa.DateTime(timezone=True))
    )
    op.add_column(
        "assignment_stage_submissions",
        sa.Column(
            "received_by_user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="RESTRICT")
        ),
    )


def downgrade() -> None:
    op.drop_column("assignment_stage_progress", "individual_due_at")
    op.drop_column("assignment_stage_submissions", "received_by_user_id")
    op.drop_column("assignment_stage_submissions", "received_at")
