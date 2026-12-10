"""Store comments with their assignment and author."""

import sqlalchemy as sa
from alembic import op

revision = "b24f890ef611"
down_revision = "f81a32c97b04"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "work_comments",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("assignment_id", sa.BigInteger(), sa.ForeignKey("assignments.id"), nullable=False),
        sa.Column("author_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
    )
    op.create_index("ix_work_comments_assignment_id", "work_comments", ["assignment_id"])


def downgrade() -> None:
    op.drop_table("work_comments")
