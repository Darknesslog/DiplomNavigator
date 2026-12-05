"""Topic visibility, ownership, and moderation behavior."""

from fastapi.testclient import TestClient


def test_student_sees_only_published_topics(client: TestClient, bearer):
    response = client.get("/topics", headers=bearer(3))

    assert response.status_code == 200
    assert [topic["id"] for topic in response.json()] == [1]


def test_supervisor_creates_topic_for_self(client: TestClient, bearer):
    response = client.post(
        "/topics",
        json={
            "period_id": 1,
            "title": "New supervisor topic",
            "description": "Description",
        },
        headers=bearer(4),
    )

    assert response.status_code == 201, response.text
    assert response.json()["supervisor_id"] == 2
    assert response.json()["department_id"] == 1
    assert response.json()["status"] == "draft"


def test_department_head_can_create_company_topic_for_own_department(
    client: TestClient, bearer
):
    response = client.post(
        "/topics",
        json={
            "period_id": 1,
            "supervisor_id": 2,
            "title": "Partner topic",
            "description": "A topic proposed by a commercial partner.",
            "source": "company",
            "company_name": "Partner LLC",
        },
        headers=bearer(2),
    )

    assert response.status_code == 201, response.text
    assert response.json()["source"] == "company"
    assert response.json()["company_name"] == "Partner LLC"
    assert response.json()["status"] == "published"
    assert response.json()["published_at"] is not None
    assert response.json()["source_label"] == "Тема от партнера"
    student_topics = client.get("/topics", headers=bearer(3))
    assert student_topics.status_code == 200
    partner_topic = next(
        topic for topic in student_topics.json() if topic["id"] == response.json()["id"]
    )
    assert partner_topic["status_label"] == "Открыта для заявок"
    assert partner_topic["source_label"] == "Тема от партнера"


def test_supervisor_cannot_create_topic_for_another_supervisor(client: TestClient, bearer):
    response = client.post(
        "/topics",
        json={
            "period_id": 1,
            "supervisor_id": 1,
            "title": "Invalid ownership",
            "description": "This request must fail ownership validation.",
        },
        headers=bearer(4),
    )

    assert response.status_code == 403


def test_department_head_publishes_only_own_department_topic(client: TestClient, bearer):
    own = client.patch(
        "/topics/2/status",
        json={"status": "published"},
        headers=bearer(2),
    )
    foreign = client.patch(
        "/topics/2/status",
        json={"status": "published"},
        headers=bearer(7),
    )

    assert own.status_code == 200
    assert own.json()["published_at"] is not None
    assert foreign.status_code == 403


def test_topic_can_be_returned_edited_and_resubmitted(client: TestClient, bearer):
    created = client.post(
        "/topics",
        headers=bearer(4),
        json={
            "period_id": 1,
            "title": "Topic to revise",
            "description": "Original description",
        },
    )
    assert created.status_code == 201, created.text
    topic_id = created.json()["id"]

    returned = client.patch(
        f"/topics/{topic_id}/status",
        headers=bearer(2),
        json={"status": "changes_requested", "comment": "Clarify the expected result"},
    )
    assert returned.status_code == 200, returned.text
    assert returned.json()["last_moderation_comment"] == "Clarify the expected result"

    edited = client.patch(
        f"/topics/{topic_id}",
        headers=bearer(4),
        json={"description": "Revised description"},
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["description"] == "Revised description"
    assert edited.json()["status"] == "changes_requested"

    resubmitted = client.post(f"/topics/{topic_id}/submit", headers=bearer(4))
    assert resubmitted.status_code == 200, resubmitted.text
    assert resubmitted.json()["status"] == "draft"

    published = client.patch(
        f"/topics/{topic_id}/status",
        headers=bearer(2),
        json={"status": "published"},
    )
    assert published.status_code == 200


def test_supervisor_team_topic_reports_and_notifies_planned_overload(
    client: TestClient, bearer
):
    response = client.post(
        "/topics",
        headers=bearer(4),
        json={
            "period_id": 1,
            "title": "Team topic",
            "description": "A collaborative topic.",
            "max_students": 6,
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["planned_supervisor_load"] == 7
    assert response.json()["supervisor_max_students"] == 5
    assert response.json()["planned_load_exceeds_limit"] is True
    notices = client.get("/notifications", headers=bearer(2)).json()
    assert notices[0]["kind"] == "supervisor_load_warning"


def test_department_head_can_confirm_planned_limit_increase(
    client: TestClient, bearer
):
    response = client.post(
        "/topics",
        headers=bearer(2),
        json={
            "period_id": 1,
            "supervisor_id": 2,
            "title": "Approved team topic",
            "description": "A team topic with confirmed capacity.",
            "max_students": 6,
            "increase_supervisor_limit": True,
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["status"] == "published"
    assert response.json()["planned_supervisor_load"] == 7
    assert response.json()["supervisor_max_students"] == 7
    notices = client.get("/notifications", headers=bearer(4)).json()
    assert notices[0]["kind"] == "supervisor_limit_changed"
