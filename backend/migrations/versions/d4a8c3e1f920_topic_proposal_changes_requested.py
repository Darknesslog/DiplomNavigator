"""Support changes_requested and resubmitted states on topic proposals.

Revision ID: d4a8c3e1f920
Revises: a39b10ef7712
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d4a8c3e1f920"
down_revision: str | None = "a39b10ef7712"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Widen status/action columns to 32 chars and extend CHECK constraints."""
    with op.batch_alter_table("topic_proposals") as batch_op:
        batch_op.drop_constraint("topic_proposal_status", type_="check")
        batch_op.alter_column(
            "status",
            existing_type=sa.String(length=16),
            type_=sa.String(length=32),
            existing_nullable=False,
            existing_server_default="pending",
        )
        batch_op.create_check_constraint(
            "topic_proposal_status",
            "status IN ('pending', 'changes_requested', 'approved', 'rejected')",
        )

    with op.batch_alter_table("topic_proposal_history") as batch_op:
        batch_op.drop_constraint("topic_proposal_history_action", type_="check")
        batch_op.alter_column(
            "action",
            existing_type=sa.String(length=16),
            type_=sa.String(length=32),
            existing_nullable=False,
        )
        batch_op.create_check_constraint(
            "topic_proposal_history_action",
            "action IN ('submitted', 'changes_requested', 'resubmitted', 'approved', 'rejected')",
        )


def downgrade() -> None:
    """Revert topic proposal status/action columns and CHECK constraints."""
    with op.batch_alter_table("topic_proposal_history") as batch_op:
        batch_op.drop_constraint("topic_proposal_history_action", type_="check")
        batch_op.alter_column(
            "action",
            existing_type=sa.String(length=32),
            type_=sa.String(length=16),
            existing_nullable=False,
        )
        batch_op.create_check_constraint(
            "topic_proposal_history_action",
            "action IN ('submitted', 'approved', 'rejected')",
        )

    with op.batch_alter_table("topic_proposals") as batch_op:
        batch_op.drop_constraint("topic_proposal_status", type_="check")
        batch_op.alter_column(
            "status",
            existing_type=sa.String(length=32),
            type_=sa.String(length=16),
            existing_nullable=False,
            existing_server_default="pending",
        )
        batch_op.create_check_constraint(
            "topic_proposal_status",
            "status IN ('pending', 'approved', 'rejected')",
        )
