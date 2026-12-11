"""Add student topic proposals and explicit team invitations."""

import sqlalchemy as sa
from alembic import op

revision = "6d9a3b2c1f40"
down_revision = "5b8d1e4f2a70"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "topic_proposals",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "student_id",
            sa.BigInteger(),
            sa.ForeignKey("students.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "period_id",
            sa.BigInteger(),
            sa.ForeignKey("academic_periods.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "department_id",
            sa.BigInteger(),
            sa.ForeignKey("departments.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "program_code",
            sa.String(length=8),
            sa.ForeignKey("academic_programs.code", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column(
            "preferred_supervisor_id",
            sa.BigInteger(),
            sa.ForeignKey("teachers.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=100), nullable=True),
        sa.Column("student_motivation", sa.Text(), nullable=True),
        sa.Column("max_students", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column(
            "decided_by_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_comment", sa.Text(), nullable=True),
        sa.Column(
            "topic_id",
            sa.BigInteger(),
            sa.ForeignKey("topics.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("max_students > 0", name="topic_proposal_capacity_positive"),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')", name="topic_proposal_status"
        ),
        sa.UniqueConstraint("topic_id", name="uq_topic_proposals_topic_id"),
        comment="Студенческие предложения тем до решения кафедры",
    )
    op.create_index("ix_topic_proposals_student_id", "topic_proposals", ["student_id"])
    op.create_index("ix_topic_proposals_department_id", "topic_proposals", ["department_id"])
    op.create_index("ix_topic_proposals_program_code", "topic_proposals", ["program_code"])
    op.create_index(
        "ix_topic_proposals_department_status", "topic_proposals", ["department_id", "status"]
    )

    op.create_table(
        "topic_proposal_invitations",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "proposal_id",
            sa.BigInteger(),
            sa.ForeignKey("topic_proposals.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "student_id",
            sa.BigInteger(),
            sa.ForeignKey("students.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'cancelled')",
            name="topic_proposal_invitation_status",
        ),
        sa.UniqueConstraint("proposal_id", "student_id", name="topic_proposal_invitee_unique"),
        comment="Приглашения сокурсников в команду студенческой темы",
    )
    op.create_index(
        "ix_topic_proposal_invitations_student_id",
        "topic_proposal_invitations",
        ["student_id"],
    )
    op.create_index(
        "ix_topic_proposal_invitations_student_status",
        "topic_proposal_invitations",
        ["student_id", "status"],
    )

    op.create_table(
        "topic_proposal_history",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "proposal_id",
            sa.BigInteger(),
            sa.ForeignKey("topic_proposals.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("action", sa.String(length=16), nullable=False),
        sa.Column(
            "changed_by_user_id",
            sa.BigInteger(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column(
            "topic_id",
            sa.BigInteger(),
            sa.ForeignKey("topics.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "action IN ('submitted', 'approved', 'rejected')",
            name="topic_proposal_history_action",
        ),
        comment="История подачи и решения по студенческому предложению",
    )
    op.create_index(
        "ix_topic_proposal_history_proposal_created",
        "topic_proposal_history",
        ["proposal_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_topic_proposal_history_proposal_created", table_name="topic_proposal_history")
    op.drop_table("topic_proposal_history")
    op.drop_index(
        "ix_topic_proposal_invitations_student_status",
        table_name="topic_proposal_invitations",
    )
    op.drop_index(
        "ix_topic_proposal_invitations_student_id", table_name="topic_proposal_invitations"
    )
    op.drop_table("topic_proposal_invitations")
    op.drop_index("ix_topic_proposals_department_status", table_name="topic_proposals")
    op.drop_index("ix_topic_proposals_program_code", table_name="topic_proposals")
    op.drop_index("ix_topic_proposals_department_id", table_name="topic_proposals")
    op.drop_index("ix_topic_proposals_student_id", table_name="topic_proposals")
    op.drop_table("topic_proposals")
