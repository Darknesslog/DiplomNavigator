"""Student application and timeout behavior."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app.models import (
    Application,
    ApplicationStatus,
    Notification,
    Student,
    Topic,
    TopicStatus,
)
from backend.app.services.application import expire_overdue_applications


def test_student_creates_application_for_published_topic(client: TestClient, bearer, sessions):
    with sessions() as db:
        topic = db.get(Topic, 2)
        topic.status = TopicStatus.PUBLISHED
        db.commit()

    response = client.post(
        "/topics/2/applications",
        json={"motivation": "This topic matches my interests."},
        headers=bearer(3),
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "pending"
    assert body["topic_id"] == 2
    assert body["expires_at"] is not None


def test_student_cannot_apply_to_topic_with_pending_application(
    client: TestClient, bearer, sessions
):
    with sessions() as db:
        topic = db.get(Topic, 2)
        topic.status = TopicStatus.PUBLISHED
        db.add(Application(student_id=1, topic_id=2, status=ApplicationStatus.PENDING))
        db.commit()

    response = client.post(
        "/topics/2/applications",
        json={},
        headers=bearer(3),
    )

    assert response.status_code == 409
    assert response.json()["detail"] in {
        "Student already has an active application",
        "Topic already has a pending application",
    }


def test_rejection_blocks_only_same_student_during_cooldown(client: TestClient, bearer):
    response = client.patch(
        "/supervisor/applications/1/reject",
        json={"comment": "Please choose another topic."},
        headers=bearer(4),
    )
    assert response.status_code == 200

    retry = client.post(
        "/topics/1/applications",
        json={},
        headers=bearer(3),
    )
    assert retry.status_code == 409
    assert "temporarily unavailable" in retry.json()["detail"]


def test_explicit_expiration_preserves_topic(client: TestClient, bearer, sessions):
    with sessions() as db:
        application = db.get(Application, 1)
        application.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()

    response = client.get("/topics", headers=bearer(5))

    assert response.status_code == 200
    with sessions() as db:
        assert db.get(Application, 1).status == ApplicationStatus.PENDING
        assert expire_overdue_applications(db) == 1
        db.commit()
    with sessions() as db:
        application = db.get(Application, 1)
        topic = db.get(Topic, 1)
        assert application.status == ApplicationStatus.EXPIRED
        assert topic.status == TopicStatus.PUBLISHED
        assert topic.archive_reason is None
        assert len(application.history) == 1
        assert db.scalar(select(Notification)).kind == "application_expired"


def test_student_cannot_apply_to_archived_topic(client: TestClient, bearer, sessions):
    with sessions() as db:
        topic = db.get(Topic, 1)
        topic.status = TopicStatus.ARCHIVED
        db.commit()

    response = client.post(
        "/topics/1/applications",
        json={},
        headers=bearer(5),
    )

    assert response.status_code == 409


def test_team_topic_accepts_multiple_applications_and_rejects_overflow(
    client: TestClient, bearer, sessions
):
    with sessions() as db:
        topic = db.get(Topic, 2)
        topic.status = TopicStatus.PUBLISHED
        topic.max_students = 2
        db.get(Student, 2).department_id = 1
        db.get(Student, 4).department_id = 1
        db.commit()

    applications = []
    for student_user_id in (3, 5, 9):
        response = client.post(
            "/topics/2/applications", json={}, headers=bearer(student_user_id)
        )
        assert response.status_code == 201, response.text
        applications.append(response.json())
    assert [row["status"] for row in applications] == ["pending"] * 3

    for application in applications[:2]:
        response = client.patch(
            f"/reservations/{application['id']}/approve", json={}, headers=bearer(2)
        )
        assert response.status_code == 200, response.text

    with sessions() as db:
        overflow = db.get(Application, applications[2]["id"])
        assert overflow.status == ApplicationStatus.REJECTED
        assert overflow.cooldown_until is None
        assert overflow.decision_comment == "Команда на тему уже собрана"
        assert db.get(Topic, 2).active_assignment_count == 2


def test_expiration_notifies_topic_owner_and_department_head(
    client: TestClient, bearer, sessions
):
    with sessions() as db:
        db.get(Application, 1).expires_at = datetime.now(UTC) - timedelta(seconds=1)
        db.commit()
    scope = client.put(
        "/supervisor/group-scope",
        headers=bearer(4),
        json={"group_ids": [1]},
    )
    assert scope.status_code == 200, scope.text

    with sessions() as db:
        assert expire_overdue_applications(db) == 1
        db.commit()

    for user_id in (2, 4):
        notifications = client.get("/notifications", headers=bearer(user_id)).json()
        assert notifications[0]["kind"] == "application_expired"
        assert notifications[0]["title"] == "Просрочена заявка на тему"
