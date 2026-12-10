"""Store assignment files and preserve existing attachment owners."""

import sqlalchemy as sa
from alembic import op

revision = "f39d8b27a100"
down_revision = "b24f890ef611"
branch_labels = None
depends_on = None
OWNER_CHECK = "ck_attachments_exactly_one_owner"


def upgrade() -> None:
    op.add_column(
        "attachments", sa.Column("assignment_id", sa.BigInteger(), sa.ForeignKey("assignments.id"))
    )
    op.create_index("ix_attachments_assignment_id", "attachments", ["assignment_id"])
    op.drop_constraint(op.f(OWNER_CHECK), "attachments", type_="check")
    op.create_check_constraint(
        op.f(OWNER_CHECK), "attachments", "num_nonnulls(topic_id, application_id, assignment_id) = 1"
    )
    op.create_table(
        "attachment_chunks",
        sa.Column(
            "attachment_id", sa.BigInteger(), sa.ForeignKey("attachments.id"), primary_key=True
        ),
        sa.Column("position", sa.Integer(), primary_key=True),
        sa.Column("content", sa.LargeBinary(), nullable=False),
    )


def downgrade() -> None:
    if op.get_bind().scalar(
        sa.text("select exists(select 1 from attachments where assignment_id is not null)")
    ):
        raise RuntimeError("Downgrade blocked: assignment files exist.")
    op.drop_table("attachment_chunks")
    op.drop_constraint(op.f(OWNER_CHECK), "attachments", type_="check")
    op.drop_column("attachments", "assignment_id")
    op.create_check_constraint(
        op.f(OWNER_CHECK), "attachments", "num_nonnulls(topic_id, application_id) = 1"
    )
