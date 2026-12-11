"""Support team-topic capacity and repeatable topic applications.

Revision ID: e3a9c5d7f201
Revises: c0d820552090
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e3a9c5d7f201"
down_revision: str = "c0d820552090"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "teacher_study_groups",
        sa.Column("teacher_id", sa.BigInteger(), nullable=False),
        sa.Column("study_group_id", sa.BigInteger(), nullable=False),
        sa.ForeignKeyConstraint(
            ["teacher_id"],
            ["teachers.id"],
            name=op.f("fk_teacher_study_groups_teacher_id_teachers"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["study_group_id"],
            ["study_groups.id"],
            name=op.f("fk_teacher_study_groups_study_group_id_study_groups"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "teacher_id", "study_group_id", name=op.f("pk_teacher_study_groups")
        ),
    )
    op.add_column(
        "topics",
        sa.Column("max_students", sa.SmallInteger(), server_default="1", nullable=False),
    )
    op.add_column("topics", sa.Column("last_moderation_comment", sa.Text(), nullable=True))
    op.create_check_constraint(
        "topic_max_students_positive", "topics", "max_students > 0"
    )
    with op.batch_alter_table("topics") as batch:
        batch.drop_constraint(op.f("ck_topics_topic_status"), type_="check")
        batch.create_check_constraint(
            "topic_status",
            "status IN ('draft', 'published', 'changes_requested', 'rejected', 'archived')",
        )
    op.drop_index("uq_applications_topic_id_active", table_name="applications")
    op.drop_index("uq_assignments_topic_not_cancelled", table_name="assignments")


def downgrade() -> None:
    conflicts = op.get_bind().scalar(sa.text(
        "SELECT EXISTS (SELECT 1 FROM assignments WHERE status <> 'cancelled' "
        "GROUP BY topic_id HAVING COUNT(*) > 1)"
    ))
    if conflicts:
        raise RuntimeError(
            "Downgrade blocked: multiple non-cancelled assignments share a topic. "
            "All assignments are preserved."
        )
    op.drop_table("teacher_study_groups")
    op.create_index(
        "uq_applications_topic_id_active",
        "applications",
        ["topic_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'approved')"),
        sqlite_where=sa.text("status IN ('pending', 'approved')"),
    )
    op.create_index(
        "uq_assignments_topic_not_cancelled",
        "assignments",
        ["topic_id"],
        unique=True,
        postgresql_where=sa.text("status <> 'cancelled'"),
        sqlite_where=sa.text("status <> 'cancelled'"),
    )
    with op.batch_alter_table("topics") as batch:
        batch.drop_constraint(op.f("ck_topics_topic_status"), type_="check")
        batch.create_check_constraint(
            "topic_status",
            "status IN ('draft', 'published', 'rejected', 'archived')",
        )
    op.drop_constraint(
        op.f("ck_topics_topic_max_students_positive"), "topics", type_="check"
    )
    op.drop_column("topics", "last_moderation_comment")
    op.drop_column("topics", "max_students")
