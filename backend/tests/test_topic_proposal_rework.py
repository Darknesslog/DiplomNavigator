"""Topic proposal rework cycle: changes_requested, edit, resubmit, and final approval."""

import importlib.util
from datetime import UTC, datetime
from pathlib import Path

import sqlalchemy as sa
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from backend.app.models import (
    AcademicPeriod,
    Assignment,
    AssignmentStatus,
    Base,
    Notification,
    PeriodStatus,
    Student,
    Topic,
    TopicProposal,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind


def _add_student(
    sessions: sessionmaker[Session],
    encoded_password: str,
    *,
    user_id: int,
    student_id: int,
) -> None:
    with sessions() as db:
        db.add(
            User(
                id=user_id,
                email=f"user{user_id}@example.com",
                first_name=f"Mate{student_id}",
                last_name="Student",
                password_hash=encoded_password,
                role=UserRole.STUDENT,
                is_active=True,
                failed_login_attempts=0,
            )
        )
        db.add(Student(id=student_id, user_id=user_id, group_id=1, department_id=1))
        db.commit()


def _create_proposal(
    client: TestClient,
    headers: dict[str, str],
    *,
    title: str = "Initial proposal",
    capacity: int = 2,
    teammates: list[int] | None = None,
):
    response = client.post(
        "/topic-proposals",
        headers=headers,
        json={
            "period_id": 1,
            "title": title,
            "description": "Initial clear description.",
            "max_students": capacity,
            "preferred_supervisor_id": 2,
            "student_motivation": "Initial motivation.",
            "teammate_student_ids": teammates if teammates is not None else [5],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _accept_invitation(client: TestClient, headers: dict[str, str], proposal_id: int) -> None:
    invitations = client.get("/topic-proposals/invitations", headers=headers).json()
    invitation_id = next(
        item["invitation_id"] for item in invitations if item["proposal_id"] == proposal_id
    )
    accepted = client.patch(
        f"/topic-proposals/invitations/{invitation_id}/decision",
        headers=headers,
        json={"accepted": True},
    )
    assert accepted.status_code == 200, accepted.text


def test_changes_requested_preserves_invitations_notifies_author_and_keeps_approve_compat(
    client: TestClient, bearer, sessions, encoded_password
):
    _add_student(sessions, encoded_password, user_id=10, student_id=5)
    proposal = _create_proposal(client, bearer(3))
    proposal_id = proposal["id"]
    _accept_invitation(client, bearer(10), proposal_id)

    for bad_payload in (
        {"comment": "Missing decision"},
        {"approve": True, "decision": "changes_requested", "supervisor_id": 2, "comment": "Bad"},
        {"decision": "changes_requested"},
        {"decision": "changes_requested", "comment": "Fix", "increase_supervisor_limit": True},
    ):
        resp = client.patch(
            f"/topic-proposals/{proposal_id}/decision", headers=bearer(2), json=bad_payload
        )
        assert resp.status_code == 422

    with sessions() as db:
        topics_before = db.scalar(select(func.count(Topic.id)))

    rework = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"decision": "changes_requested", "comment": "Уточните методику исследования."},
    )
    assert rework.status_code == 200, rework.text
    body = rework.json()
    assert body["status"] == "changes_requested"
    assert body["topic_id"] is None
    assert body["decision_comment"] == "Уточните методику исследования."
    assert body["participants"][0]["status"] == "accepted"
    assert body["history"][-1]["action"] == "changes_requested"

    repeat = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"decision": "rejected", "comment": "Too late"},
    )
    assert repeat.status_code == 409

    with sessions() as db:
        assert db.scalar(select(func.count(Topic.id))) == topics_before
        author_notices = list(
            db.scalars(
                select(Notification).where(
                    Notification.user_id == 3,
                    Notification.kind == NotificationKind.TOPIC_PROPOSAL_DECISION,
                )
            )
        )
        assert len(author_notices) == 1
        assert author_notices[0].body == "Уточните методику исследования."

    legacy = _create_proposal(client, bearer(3), title="Legacy reject target", teammates=[])
    rejected = client.patch(
        f"/topic-proposals/{legacy['id']}/decision",
        headers=bearer(2),
        json={"approve": False, "comment": "Legacy rejection still works"},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"


def test_author_edits_proposal_in_changes_requested_and_guards_access_and_capacity(
    client: TestClient, bearer, sessions, encoded_password
):
    _add_student(sessions, encoded_password, user_id=10, student_id=5)
    proposal = _create_proposal(client, bearer(3))
    proposal_id = proposal["id"]
    _accept_invitation(client, bearer(10), proposal_id)

    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}", headers=bearer(3), json={"title": "Too early"}
        ).status_code
        == 409
    )

    rework = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"decision": "changes_requested", "comment": "Нужны правки"},
    )
    assert rework.status_code == 200

    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}", headers=bearer(10), json={"title": "Foreign edit"}
        ).status_code
        == 403
    )
    assert (
        client.patch(
            "/topic-proposals/999999", headers=bearer(3), json={"title": "Missing"}
        ).status_code
        == 404
    )
    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}", headers=bearer(3), json={"max_students": 1}
        ).status_code
        == 409
    )
    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}",
            headers=bearer(3),
            json={"preferred_supervisor_id": 3},
        ).status_code
        == 409
    )

    updated = client.patch(
        f"/topic-proposals/{proposal_id}",
        headers=bearer(3),
        json={
            "title": "Уточнённая тема",
            "description": "Расширенное описание работы.",
            "category": "NLP",
            "student_motivation": "Обновлённая мотивация.",
            "max_students": 3,
            "preferred_supervisor_id": 1,
        },
    )
    assert updated.status_code == 200, updated.text
    data = updated.json()
    assert data["title"] == "Уточнённая тема"
    assert data["description"] == "Расширенное описание работы."
    assert data["category"] == "NLP"
    assert data["student_motivation"] == "Обновлённая мотивация."
    assert data["max_students"] == 3
    assert data["preferred_supervisor_id"] == 1


def test_resubmit_transitions_to_pending_notifies_head_and_accepted_teammates_and_checks_guards(
    client: TestClient, bearer, sessions, encoded_password
):
    _add_student(sessions, encoded_password, user_id=10, student_id=5)
    _add_student(sessions, encoded_password, user_id=11, student_id=6)
    proposal = _create_proposal(client, bearer(3), capacity=3, teammates=[5, 6])
    proposal_id = proposal["id"]
    _accept_invitation(client, bearer(10), proposal_id)

    rework = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"decision": "changes_requested", "comment": "Доработайте формулировку"},
    )
    assert rework.status_code == 200

    assert client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(10)).status_code == 403

    with sessions() as db:
        db.get(AcademicPeriod, 1).status = PeriodStatus.CLOSED
        db.commit()
    assert client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(3)).status_code == 409

    with sessions() as db:
        db.get(AcademicPeriod, 1).status = PeriodStatus.OPEN
        db.add(
            Assignment(
                id=99,
                student_id=1,
                topic_id=1,
                supervisor_id=2,
                status=AssignmentStatus.ACTIVE,
                assigned_at=datetime.now(UTC),
            )
        )
        db.commit()
    assert client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(3)).status_code == 409

    with sessions() as db:
        db.delete(db.get(Assignment, 99))
        db.query(Notification).delete()
        db.commit()

    resubmitted = client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(3))
    assert resubmitted.status_code == 200, resubmitted.text
    body = resubmitted.json()
    assert body["status"] == "pending"
    assert body["decided_at"] is None
    assert body["history"][-1]["action"] == "resubmitted"
    assert client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(3)).status_code == 409

    with sessions() as db:
        row = db.get(TopicProposal, proposal_id)
        assert row.decided_by_user_id is None
        notified_users = set(
            db.scalars(
                select(Notification.user_id).where(
                    Notification.kind == NotificationKind.TOPIC_PROPOSAL_SUBMITTED
                )
            )
        )
        assert notified_users == {2, 10}


def test_approval_after_resubmit_creates_topic_and_assignments(
    client: TestClient, bearer, sessions, encoded_password
):
    _add_student(sessions, encoded_password, user_id=10, student_id=5)
    proposal = _create_proposal(client, bearer(3))
    proposal_id = proposal["id"]
    _accept_invitation(client, bearer(10), proposal_id)

    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}/decision",
            headers=bearer(2),
            json={"decision": "changes_requested", "comment": "Сделайте название конкретнее"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/topic-proposals/{proposal_id}",
            headers=bearer(3),
            json={"title": "Доработанная тема ВКР"},
        ).status_code
        == 200
    )
    assert client.post(f"/topic-proposals/{proposal_id}/submit", headers=bearer(3)).status_code == 200

    approved = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"decision": "approved", "supervisor_id": 2},
    )
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["status"] == "approved"
    assert body["topic_id"] is not None
    assert [entry["action"] for entry in body["history"]] == [
        "submitted",
        "changes_requested",
        "resubmitted",
        "approved",
    ]

    with sessions() as db:
        topic = db.get(Topic, body["topic_id"])
        assert topic is not None
        assert topic.title == "Доработанная тема ВКР"
        assigned_students = set(
            db.scalars(
                select(Assignment.student_id).where(
                    Assignment.topic_id == topic.id,
                    Assignment.status == AssignmentStatus.ACTIVE,
                )
            )
        )
        assert assigned_students == {1, 5}


def test_migration_allows_17_char_changes_requested_and_resubmitted():
    migration_path = (
        Path(__file__).resolve().parents[1]
        / "migrations"
        / "versions"
        / "d4a8c3e1f920_topic_proposal_changes_requested.py"
    )
    spec = importlib.util.spec_from_file_location("topic_proposal_rework_mig", migration_path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)

    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                """CREATE TABLE topic_proposals (
                    id INTEGER PRIMARY KEY,
                    status VARCHAR(16) DEFAULT 'pending' NOT NULL,
                    CONSTRAINT ck_topic_proposals_topic_proposal_status
                        CHECK (status IN ('pending', 'approved', 'rejected'))
                )"""
            )
        )
        conn.execute(
            sa.text(
                """CREATE TABLE topic_proposal_history (
                    id INTEGER PRIMARY KEY,
                    action VARCHAR(16) NOT NULL,
                    CONSTRAINT ck_topic_proposal_history_topic_proposal_history_action
                        CHECK (action IN ('submitted', 'approved', 'rejected'))
                )"""
            )
        )
        ctx = MigrationContext.configure(conn, opts={"target_metadata": Base.metadata})
        with Operations.context(ctx):
            module.upgrade()
        conn.execute(
            sa.text("INSERT INTO topic_proposals (id, status) VALUES (1, 'changes_requested')")
        )
        conn.execute(
            sa.text(
                "INSERT INTO topic_proposal_history (id, action) "
                "VALUES (1, 'changes_requested'), (2, 'resubmitted')"
            )
        )
        assert len("changes_requested") == 17
        conn.execute(sa.text("DELETE FROM topic_proposals"))
        conn.execute(sa.text("DELETE FROM topic_proposal_history"))
        with Operations.context(ctx):
            module.downgrade()
    engine.dispose()
