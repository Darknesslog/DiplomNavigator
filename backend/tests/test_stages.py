"""Configurable topic-stage plans and per-student submission/review behavior."""

from datetime import UTC, datetime

from sqlalchemy import select

from backend.app.models import (
    AssignmentStageProgress,
    TopicStage,
    TopicStageHistory,
)


def add_stage(sessions, *, topic_id: int = 1, title: str = "Research"):
    with sessions() as db:
        stage = TopicStage(
            topic_id=topic_id,
            title=title,
            description="Collect and analyze source material.",
            position=0,
            due_at=datetime(2027, 1, 15, tzinfo=UTC),
            created_by_user_id=4,
        )
        db.add(stage)
        db.commit()
        return stage.id


def test_topic_accepts_arbitrary_stage_names_and_leaves_stage_list_empty_by_default(client, bearer):
    created = client.post(
        "/topics",
        headers=bearer(4),
        json={
            "period_id": 1,
            "title": "Configurable plan",
            "description": "A topic with a user-defined plan.",
            "stages": [
                {
                    "title": "Data collection",
                    "description": "Gather the required materials.",
                    "due_at": "2027-01-15T12:00:00Z",
                },
                {
                    "title": "Prototype review",
                    "due_at": "2027-02-01T12:00:00Z",
                },
            ],
        },
    )
    assert created.status_code == 201, created.text
    topic_id = created.json()["id"]
    stages = client.get(f"/topics/{topic_id}/stages", headers=bearer(4))
    assert stages.status_code == 200
    assert [stage["title"] for stage in stages.json()] == [
        "Data collection",
        "Prototype review",
    ]
    assert [stage["position"] for stage in stages.json()] == [0, 1]

    empty_plan = client.get("/topics/2/stages", headers=bearer(2))
    assert empty_plan.status_code == 200
    assert empty_plan.json() == []


def test_assignment_submission_is_not_readiness_until_supervisor_accepts(client, bearer, sessions):
    add_stage(sessions)
    approved = client.patch("/reservations/1/approve", json={}, headers=bearer(4))
    assert approved.status_code == 200, approved.text
    work = client.get("/works/me", headers=bearer(3)).json()[0]
    assert work["stage_count"] == 1
    assert work["completed_stage_count"] == 0
    assert work["readiness_percent"] == 0

    stage_id = client.get("/topics/1/stages", headers=bearer(4)).json()[0]["id"]
    submitted = client.post(
        f"/works/1/stages/{stage_id}/submissions",
        headers=bearer(3),
        json={"comment": "Initial draft is ready for review."},
    )
    assert submitted.status_code == 201, submitted.text
    assert submitted.json()["comment"] == "Initial draft is ready for review."

    before_acceptance = client.get("/works/1/stages", headers=bearer(3))
    assert before_acceptance.status_code == 200
    assert before_acceptance.json()["readiness_percent"] == 0
    assert before_acceptance.json()["stages"][0]["completed_at"] is None

    accepted = client.post(
        f"/works/1/stages/{stage_id}/accept",
        headers=bearer(4),
        json={"comment": "Accepted."},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["completion_comment"] == "Accepted."

    after_acceptance = client.get("/works/1/stages", headers=bearer(3))
    assert after_acceptance.json()["readiness_percent"] == 100
    assert after_acceptance.json()["completed_stage_count"] == 1


    archived = client.delete(f"/topics/1/stages/{stage_id}", headers=bearer(4))
    assert archived.status_code == 204
    retained = client.get("/works/1/stages", headers=bearer(3)).json()
    assert retained["readiness_percent"] == 100
    assert retained["stages"][0]["is_included"] is True

def test_assignment_without_a_stage_plan_has_no_readiness_percentage(client, bearer):
    approved = client.patch("/reservations/1/approve", json={}, headers=bearer(4))
    assert approved.status_code == 200

    work = client.get("/works/me", headers=bearer(3)).json()[0]
    assert work["stage_count"] == 0
    assert work["completed_stage_count"] == 0
    assert work["readiness_percent"] is None


def test_topic_stage_edits_update_active_work_and_archival_keeps_history(client, bearer, sessions):
    first_stage_id = add_stage(sessions)
    approved = client.patch("/reservations/1/approve", json={}, headers=bearer(4))
    assert approved.status_code == 200, approved.text

    added = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={
            "title": "Prototype",
            "description": "Build and test a prototype.",
            "due_at": "2027-02-15T12:00:00Z",
        },
    )
    assert added.status_code == 201, added.text
    added_stage_id = added.json()["id"]

    progress = client.get("/works/1/stages", headers=bearer(3)).json()
    assert progress["stage_count"] == 2
    assert len(progress["stages"]) == 2

    edited = client.put(
        f"/topics/1/stages/{first_stage_id}",
        headers=bearer(4),
        json={
            "title": "Updated research",
            "description": "Revised work scope.",
            "due_at": "2027-01-20T12:00:00Z",
            "position": 1,
        },
    )
    assert edited.status_code == 200, edited.text
    progress = client.get("/works/1/stages", headers=bearer(3)).json()
    edited_snapshot = next(
        stage for stage in progress["stages"] if stage["topic_stage_id"] == first_stage_id
    )
    assert edited_snapshot["title"] == "Updated research"
    assert edited_snapshot["position"] == 1

    archived = client.delete(
        f"/topics/1/stages/{first_stage_id}",
        headers=bearer(4),
    )
    assert archived.status_code == 204
    progress = client.get("/works/1/stages", headers=bearer(3)).json()
    archived_snapshot = next(
        stage for stage in progress["stages"] if stage["topic_stage_id"] == first_stage_id
    )
    assert archived_snapshot["is_included"] is False
    assert progress["stage_count"] == 1

    with sessions() as db:
        history = list(
            db.scalars(
                select(TopicStageHistory).where(TopicStageHistory.topic_stage_id == added_stage_id)
            )
        )
        assert [event.action for event in history] == ["created"]
        first_stage_history = list(
            db.scalars(
                select(TopicStageHistory)
                .where(TopicStageHistory.topic_stage_id == first_stage_id)
                .order_by(TopicStageHistory.id)
            )
        )
        assert [event.action for event in first_stage_history] == ["updated", "archived"]
        progress_row = db.scalar(
            select(AssignmentStageProgress).where(
                AssignmentStageProgress.topic_stage_id == first_stage_id
            )
        )
        assert progress_row is not None


def test_stage_actions_enforce_assignment_scope_and_submission_before_acceptance(
    client, bearer, sessions
):
    stage_id = add_stage(sessions)
    approved = client.patch("/reservations/1/approve", json={}, headers=bearer(4))
    assert approved.status_code == 200

    assert client.get("/works/1/stages", headers=bearer(5)).status_code == 404
    assert (
        client.post(
            f"/works/1/stages/{stage_id}/accept",
            headers=bearer(6),
            json={},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/topics/1/stages",
            headers=bearer(6),
            json={
                "title": "Out-of-scope stage",
                "due_at": "2027-03-01T12:00:00Z",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/works/1/stages/{stage_id}/accept",
            headers=bearer(4),
            json={},
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/works/1/stages/{stage_id}/submissions",
            headers=bearer(5),
            json={},
        ).status_code
        == 404
    )
