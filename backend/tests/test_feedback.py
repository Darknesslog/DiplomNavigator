"""Private stage-feedback workflow and department visibility rules."""

from datetime import UTC, datetime

from sqlalchemy import select

from backend.app.models import (
    AssignmentStageFeedback,
    AssignmentStageFeedbackHistory,
    AttentionSignal,
    Notification,
)


def accept_stage(client, bearer):
    created = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={
            "title": "Research",
            "due_at": datetime(2027, 1, 15, 12, tzinfo=UTC).isoformat(),
        },
    )
    assert created.status_code == 201, created.text
    stage_id = created.json()["id"]
    approved = client.patch("/reservations/1/approve", headers=bearer(4), json={})
    assert approved.status_code == 200, approved.text
    submitted = client.post(
        f"/works/1/stages/{stage_id}/submissions",
        headers=bearer(3),
        json={"comment": "Work is ready."},
    )
    assert submitted.status_code == 201, submitted.text
    receipt = client.put(
        f"/works/1/stages/{stage_id}/submissions/{submitted.json()['id']}/receipt",
        headers=bearer(4),
    )
    assert receipt.status_code == 200, receipt.text
    accepted = client.post(
        f"/works/1/stages/{stage_id}/accept",
        headers=bearer(4),
        json={},
    )
    assert accepted.status_code == 200, accepted.text
    return stage_id, accepted.json()["id"]


def test_participants_can_only_see_and_edit_their_own_feedback(client, bearer, sessions):
    stage_id, progress_id = accept_stage(client, bearer)
    path = f"/works/1/stages/{stage_id}/feedback/me"

    before_acceptance_route = client.get("/works/1/stages", headers=bearer(3))
    assert before_acceptance_route.status_code == 200
    assert before_acceptance_route.json()["stages"][0]["my_feedback"] is None

    first = client.put(path, headers=bearer(4), json={"rating": 2})
    assert first.status_code == 200, first.text
    assert first.json()["rating"] == 2
    assert first.json()["comment"] is None

    student_view = client.get("/works/1/stages", headers=bearer(3)).json()
    assert student_view["stages"][0]["my_feedback"] is None
    supervisor_view = client.get("/works/1/stages", headers=bearer(4)).json()
    own = supervisor_view["stages"][0]["my_feedback"]
    assert own["rating"] == 2
    assert own["comment"] is None
    student_feedback = client.put(
        path,
        headers=bearer(3),
        json={"rating": 5, "comment": "Clear instructions."},
    )
    assert student_feedback.status_code == 200
    supervisor_view = client.get("/works/1/stages", headers=bearer(4)).json()
    assert supervisor_view["stages"][0]["my_feedback"]["rating"] == 2

    edited = client.put(
        path,
        headers=bearer(4),
        json={"rating": 4, "comment": "Good progress."},
    )
    assert edited.status_code == 200
    assert edited.json()["rating"] == 4
    student_own_feedback = client.get("/works/1/stages", headers=bearer(3)).json()["stages"][0][
        "my_feedback"
    ]
    assert student_own_feedback["rating"] == 5
    assert student_own_feedback["comment"] == "Clear instructions."
    with sessions() as db:
        feedback = db.scalar(
            select(AssignmentStageFeedback).where(
                AssignmentStageFeedback.stage_progress_id == progress_id,
                AssignmentStageFeedback.author_user_id == 4,
            )
        )
        assert feedback is not None
        history = list(
            db.scalars(
                select(AssignmentStageFeedbackHistory)
                .where(AssignmentStageFeedbackHistory.feedback_id == feedback.id)
                .order_by(AssignmentStageFeedbackHistory.id)
            )
        )
        assert [(entry.previous_rating, entry.rating) for entry in history] == [
            (None, 2),
            (2, 4),
        ]


def test_low_student_rating_notifies_department_and_low_supervisor_rating_creates_signal(
    client, bearer, sessions
):
    stage_id, _ = accept_stage(client, bearer)
    low_student_feedback = client.put(
        f"/works/1/stages/{stage_id}/feedback/me",
        headers=bearer(3),
        json={"rating": 1},
    )
    assert low_student_feedback.status_code == 200, low_student_feedback.text

    with sessions() as db:
        notice_rows = list(
            db.scalars(select(Notification).where(Notification.kind == "low_stage_feedback"))
        )
        assert [row.user_id for row in notice_rows] == [2]
        assert db.scalar(select(AttentionSignal).where(AttentionSignal.kind == "feedback")) is None

    for rating in (2, 4, 1):
        edited_student_feedback = client.put(
            f"/works/1/stages/{stage_id}/feedback/me",
            headers=bearer(3),
            json={"rating": rating},
        )
        assert edited_student_feedback.status_code == 200
    with sessions() as db:
        notices = db.scalars(select(Notification).where(Notification.kind == "low_stage_feedback"))
        assert len(list(notices)) == 2

    low_supervisor_feedback = client.put(
        f"/works/1/stages/{stage_id}/feedback/me",
        headers=bearer(4),
        json={"rating": 2, "comment": "Needs revision."},
    )
    assert low_supervisor_feedback.status_code == 200, low_supervisor_feedback.text
    signals = client.get("/department/attention", headers=bearer(2))
    assert signals.status_code == 200
    assert len(signals.json()) == 1
    assert signals.json()[0]["kind"] == "feedback"
    assert signals.json()[0]["reason"] == "low_rating"

    revised = client.put(
        f"/works/1/stages/{stage_id}/feedback/me",
        headers=bearer(4),
        json={"rating": 4},
    )
    assert revised.status_code == 200
    assert client.get("/department/attention", headers=bearer(2)).json() == []
    history = client.get("/department/attention?include_resolved=true", headers=bearer(2))
    assert history.status_code == 200
    assert history.json()[0]["status"] == "resolved"
    assert "исправления оценки" in history.json()[0]["resolution_comment"]

    department_feedback = client.get("/department/feedback?author_role=nauchruk", headers=bearer(2))
    assert department_feedback.status_code == 200
    assert department_feedback.json()[0]["rating"] == 4
    assert len(department_feedback.json()[0]["history"]) == 2
    assert client.get("/department/feedback?author_role=student", headers=bearer(7)).json() == []


def test_feedback_requires_accepted_stage_and_rejects_unrelated_users(client, bearer, sessions):
    created = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={
            "title": "Research",
            "due_at": datetime(2027, 1, 15, 12, tzinfo=UTC).isoformat(),
        },
    )
    stage_id = created.json()["id"]
    assert client.patch("/reservations/1/approve", headers=bearer(4), json={}).status_code == 200
    before_acceptance = client.put(
        f"/works/1/stages/{stage_id}/feedback/me",
        headers=bearer(3),
        json={"rating": 5},
    )
    assert before_acceptance.status_code == 409

    submitted = client.post(
        f"/works/1/stages/{stage_id}/submissions",
        headers=bearer(3),
        json={"comment": "Work is ready."},
    )
    assert submitted.status_code == 201
    receipt = client.put(
        f"/works/1/stages/{stage_id}/submissions/{submitted.json()['id']}/receipt",
        headers=bearer(4),
    )
    assert receipt.status_code == 200
    accepted = client.post(f"/works/1/stages/{stage_id}/accept", headers=bearer(4), json={})
    assert accepted.status_code == 200
    rejected = client.put(
        f"/works/1/stages/{stage_id}/feedback/me",
        headers=bearer(6),
        json={"rating": 5},
    )
    assert rejected.status_code == 404
    assert (
        client.put(
            f"/works/1/stages/{stage_id}/feedback/me",
            headers=bearer(3),
            json={"rating": 6},
        ).status_code
        == 422
    )
    assert (
        client.get("/department/feedback?author_role=invalid", headers=bearer(2)).status_code == 422
    )
    assert (
        client.get("/department/feedback?author_role=student", headers=bearer(3)).status_code == 403
    )
