"""Student topic proposal submission, invitations, and atomic approval."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from backend.app.models import Student, User, UserRole


def add_classmate(sessions: sessionmaker[Session], encoded_password: str) -> None:
    with sessions() as db:
        db.add(
            User(
                id=10,
                email="user10@example.com",
                first_name="Teammate",
                last_name="Student",
                password_hash=encoded_password,
                role=UserRole.STUDENT,
                is_active=True,
                failed_login_attempts=0,
            )
        )
        db.add(Student(id=5, user_id=10, group_id=1, department_id=1))
        db.commit()


def submit_proposal(client: TestClient, headers, *, capacity: int = 2):
    return client.post(
        "/topic-proposals",
        headers=headers,
        json={
            "period_id": 1,
            "title": "Student-proposed topic",
            "description": "A proposal with a clear expected result.",
            "max_students": capacity,
            "preferred_supervisor_id": 2,
            "student_motivation": "I want to work on this subject.",
            "teammate_student_ids": [5],
        },
    )


def test_student_proposal_requires_and_records_classmate_confirmation(
    client: TestClient, bearer, sessions, encoded_password
):
    add_classmate(sessions, encoded_password)
    options = client.get("/topic-proposals/options", headers=bearer(3))
    assert options.status_code == 200
    assert [student["student_id"] for student in options.json()["classmates"]] == [5]
    invalid_capacity = submit_proposal(client, bearer(3), capacity=1)
    assert invalid_capacity.status_code == 422

    created = submit_proposal(client, bearer(3))

    assert created.status_code == 201, created.text
    proposal_id = created.json()["id"]
    assert created.json()["status"] == "pending"
    assert created.json()["participants"][0]["status"] == "pending"
    invitation = client.get("/topic-proposals/invitations", headers=bearer(10))
    assert invitation.status_code == 200
    assert invitation.json()[0]["proposal_id"] == proposal_id

    invitation_id = invitation.json()[0]["invitation_id"]
    accepted = client.patch(
        f"/topic-proposals/invitations/{invitation_id}/decision",
        headers=bearer(10),
        json={"accepted": True},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["invitation_status"] == "accepted"

    decided = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"approve": True, "supervisor_id": 2},
    )
    assert decided.status_code == 200, decided.text
    assert decided.json()["status"] == "approved"
    assert decided.json()["topic_id"] is not None
    assert decided.json()["participants"][0]["status"] == "accepted"

    topic = client.get("/topics", headers=bearer(3)).json()
    published = next(item for item in topic if item["id"] == decided.json()["topic_id"])
    assert published["source"] == "student"
    assert published["proposed_by_student_id"] == 1
    assert published["active_assignment_count"] == 2
    assert published["available_places"] == 0


def test_pending_invitation_can_join_after_head_approves(
    client: TestClient, bearer, sessions, encoded_password
):
    add_classmate(sessions, encoded_password)
    created = submit_proposal(client, bearer(3), capacity=3)
    proposal_id = created.json()["id"]

    approved = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"approve": True, "supervisor_id": 2},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["participants"][0]["status"] == "pending"
    assert approved.json()["topic_id"] is not None

    received = client.get("/topic-proposals/invitations", headers=bearer(10)).json()
    invitation_id = received[0]["invitation_id"]
    before_acceptance = client.get("/topics", headers=bearer(3)).json()
    pending_topic = next(
        item for item in before_acceptance if item["id"] == approved.json()["topic_id"]
    )
    assert pending_topic["active_assignment_count"] == 1
    assert pending_topic["available_places"] == 2
    response = client.patch(
        f"/topic-proposals/invitations/{invitation_id}/decision",
        headers=bearer(10),
        json={"accepted": True},
    )
    assert response.status_code == 200, response.text
    assert response.json()["invitation_status"] == "accepted"

    topic = client.get("/topics", headers=bearer(3)).json()
    published = next(item for item in topic if item["id"] == approved.json()["topic_id"])
    assert published["active_assignment_count"] == 2
    assert published["available_places"] == 1


def test_department_rejection_cancels_pending_invitation(
    client: TestClient, bearer, sessions, encoded_password
):
    add_classmate(sessions, encoded_password)
    created = submit_proposal(client, bearer(3))
    proposal_id = created.json()["id"]

    rejected = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"approve": False, "comment": "Clarify the expected research result."},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["decision_comment"] == "Clarify the expected research result."
    assert rejected.json()["participants"][0]["status"] == "cancelled"
    assert rejected.json()["topic_id"] is None


def test_proposal_and_decision_are_department_scoped(client: TestClient, bearer):
    created = client.post(
        "/topic-proposals",
        headers=bearer(3),
        json={
            "period_id": 1,
            "title": "Scoped topic",
            "description": "A valid department proposal.",
        },
    )
    assert created.status_code == 201, created.text

    foreign = client.patch(
        f"/topic-proposals/{created.json()['id']}/decision",
        headers=bearer(7),
        json={"approve": False, "comment": "Outside department"},
    )
    assert foreign.status_code == 403


def test_head_must_confirm_supervisor_limit_increase(client: TestClient, bearer):
    created = client.post(
        "/topic-proposals",
        headers=bearer(3),
        json={
            "period_id": 1,
            "title": "Large team proposal",
            "description": "A proposal that needs a larger planned capacity.",
            "max_students": 6,
        },
    )
    assert created.status_code == 201, created.text
    proposal_id = created.json()["id"]

    conflict = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={"approve": True, "supervisor_id": 2},
    )
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["code"] == "supervisor_planned_load_exceeds_limit"

    approved = client.patch(
        f"/topic-proposals/{proposal_id}/decision",
        headers=bearer(2),
        json={
            "approve": True,
            "supervisor_id": 2,
            "increase_supervisor_limit": True,
        },
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
