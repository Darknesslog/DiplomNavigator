"""Targeted Sprint 3.10 tests: Q5/Q9/Q11 defense guard and stage/attention notifications."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from backend.app.models import AssignmentStageProgress, AssignmentStageSubmission, Notification
from backend.app.models.enums import NotificationKind


def _approve_default_work(client: TestClient, bearer) -> int:
    approved = client.patch(
        "/supervisor/applications/1/approve",
        json={},
        headers=bearer(4),
    )
    assert approved.status_code == 200, approved.text
    payload = approved.json()
    if "assignment" in payload and isinstance(payload["assignment"], dict):
        return payload["assignment"]["id"]
    return payload.get("assignment_id", 1)


def test_defense_blocked_from_in_progress_without_admission(client: TestClient, bearer):
    assignment_id = _approve_default_work(client, bearer)
    response = client.patch(
        f"/supervisor/assignments/{assignment_id}/progress",
        json={"progress_percent": 100, "current_stage": "defended"},
        headers=bearer(4),
    )
    assert response.status_code == 409
    assert "admitted to defense" in response.json()["detail"].lower()


def test_defense_blocked_from_under_review_without_admission(client: TestClient, bearer):
    assignment_id = _approve_default_work(client, bearer)
    review = client.patch(
        f"/supervisor/assignments/{assignment_id}/progress",
        json={"progress_percent": 90, "current_stage": "under_review"},
        headers=bearer(4),
    )
    assert review.status_code == 200
    response = client.patch(
        f"/supervisor/assignments/{assignment_id}/progress",
        json={"progress_percent": 100, "current_stage": "defended"},
        headers=bearer(4),
    )
    assert response.status_code == 409


def test_defense_succeeds_after_admission(client: TestClient, bearer):
    assignment_id = _approve_default_work(client, bearer)
    admitted = client.patch(
        f"/supervisor/assignments/{assignment_id}/progress",
        json={"progress_percent": 100, "current_stage": "admitted_to_defense"},
        headers=bearer(4),
    )
    assert admitted.status_code == 200
    defended = client.patch(
        f"/supervisor/assignments/{assignment_id}/progress",
        json={"progress_percent": 100, "current_stage": "defended"},
        headers=bearer(4),
    )
    assert defended.status_code == 200
    assert defended.json()["status"] == "completed"
    assert defended.json()["current_stage"] == "defended"


def test_stage_lifecycle_emits_notifications(client: TestClient, bearer, sessions):
    assignment_id = _approve_default_work(client, bearer)
    due_at = (datetime.now(UTC) + timedelta(days=7)).isoformat()
    stage = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={"title": "Черновик главы 1", "description": "Введение", "due_at": due_at},
    )
    assert stage.status_code == 201, stage.text
    stage_id = stage.json()["id"]

    submitted = client.post(
        f"/works/{assignment_id}/stages/{stage_id}/submissions",
        headers=bearer(3),
        json={"comment": "Отправил черновик"},
    )
    assert submitted.status_code == 201, submitted.text
    with sessions() as db:
        submission_id = (
            db.query(AssignmentStageSubmission)
            .order_by(AssignmentStageSubmission.id.desc())
            .first()
            .id
        )

    sup_notifs = client.get("/notifications", headers=bearer(4)).json()
    assert any(n["kind"] == NotificationKind.STAGE_SUBMITTED for n in sup_notifs)

    received = client.put(
        f"/works/{assignment_id}/stages/{stage_id}/submissions/{submission_id}/receipt",
        headers=bearer(4),
    )
    assert received.status_code == 200, received.text

    accepted = client.post(
        f"/works/{assignment_id}/stages/{stage_id}/accept",
        headers=bearer(4),
        json={"comment": "Принято"},
    )
    assert accepted.status_code == 200, accepted.text

    student_kinds = {n["kind"] for n in client.get("/notifications", headers=bearer(3)).json()}
    assert NotificationKind.STAGE_RECEIVED in student_kinds
    assert NotificationKind.STAGE_ACCEPTED in student_kinds


def test_student_overdue_notifies_supervisor_once(client: TestClient, bearer, sessions):
    assignment_id = _approve_default_work(client, bearer)
    past_due = (datetime.now(UTC) - timedelta(days=2)).isoformat()
    stage = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={"title": "Просроченный этап", "description": "План", "due_at": past_due},
    )
    assert stage.status_code == 201, stage.text

    first = client.post("/department/attention/reconcile", headers=bearer(2))
    assert first.status_code == 200, first.text
    second = client.post("/department/attention/reconcile", headers=bearer(2))
    assert second.status_code == 200, second.text

    with sessions() as db:
        overdue = (
            db.query(Notification)
            .filter(
                Notification.user_id == 4,
                Notification.kind == NotificationKind.STUDENT_DEADLINE_OVERDUE,
            )
            .all()
        )
        assert len(overdue) == 1
        assert overdue[0].payload["assignment_id"] == assignment_id


def test_supervisor_review_overdue_notifies_head_and_student_once(
    client: TestClient, bearer, sessions
):
    assignment_id = _approve_default_work(client, bearer)
    past_due = datetime.now(UTC) - timedelta(days=1)
    stage = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={
            "title": "Сданный вовремя этап",
            "description": "Проверка научруком",
            "due_at": past_due.isoformat(),
        },
    )
    assert stage.status_code == 201, stage.text
    stage_id = stage.json()["id"]

    with sessions() as db:
        progress = (
            db.query(AssignmentStageProgress)
            .filter(
                AssignmentStageProgress.assignment_id == assignment_id,
                AssignmentStageProgress.topic_stage_id == stage_id,
            )
            .one()
        )
        progress.submissions.append(
            AssignmentStageSubmission(
                submitted_by_user_id=3,
                submitted_at=past_due - timedelta(hours=3),
                comment="Сдал до дедлайна",
            )
        )
        db.commit()

    first = client.post("/department/attention/reconcile", headers=bearer(2))
    assert first.status_code == 200, first.text
    second = client.post("/department/attention/reconcile", headers=bearer(2))
    assert second.status_code == 200, second.text

    with sessions() as db:
        head_notifs = (
            db.query(Notification)
            .filter(
                Notification.user_id == 2,
                Notification.kind == NotificationKind.SUPERVISOR_REVIEW_OVERDUE,
            )
            .all()
        )
        student_notifs = (
            db.query(Notification)
            .filter(
                Notification.user_id == 3,
                Notification.kind == NotificationKind.STAGE_ATTENTION_NOTICE,
            )
            .all()
        )
        assert len(head_notifs) == 1
        assert len(student_notifs) == 1
