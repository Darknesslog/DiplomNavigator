"""Department attention signals: dynamic thresholds, durable incidents, and scope."""

from datetime import UTC, datetime

from sqlalchemy import select

from backend.app.models import (
    AssignmentStageProgress,
    AssignmentStageSubmission,
    AttentionSignal,
)
from backend.app.services.activity import record_student_activity


def create_assigned_stage(client, bearer, sessions, *, starts_at, due_at):
    created = client.post(
        "/topics/1/stages",
        headers=bearer(4),
        json={"title": "Research", "due_at": due_at.isoformat()},
    )
    assert created.status_code == 201, created.text
    approved = client.patch("/reservations/1/approve", headers=bearer(4), json={})
    assert approved.status_code == 200, approved.text
    with sessions() as db:
        progress = db.scalar(
            select(AssignmentStageProgress).where(
                AssignmentStageProgress.assignment_id == 1,
                AssignmentStageProgress.topic_stage_id == created.json()["id"],
            )
        )
        assert progress is not None
        progress.created_at = starts_at
        db.commit()
        return progress.id


def test_inactivity_signal_is_saved_and_auto_resolved_after_activity(
    client, bearer, sessions, monkeypatch
):
    starts_at = datetime(2027, 1, 1, 12, tzinfo=UTC)
    due_at = datetime(2027, 1, 11, 12, tzinfo=UTC)
    now = datetime(2027, 1, 9, 12, tzinfo=UTC)
    progress_id = create_assigned_stage(
        client, bearer, sessions, starts_at=starts_at, due_at=due_at
    )
    monkeypatch.setattr("backend.app.services.attention.workflow_now", lambda _db: now)

    created = client.post("/department/attention/reconcile", headers=bearer(2))
    assert created.status_code == 200, created.text
    assert len(created.json()) == 1
    signal = created.json()[0]
    assert signal["kind"] == "inactivity"
    assert signal["reason"] == "inactivity"
    assert signal["triggered_at"] == "2027-01-09T12:00:00Z"

    with sessions() as db:
        record_student_activity(
            db,
            1,
            "meaningful_interaction",
            now,
            assignment_id=1,
            stage_progress_id=progress_id,
        )
        db.commit()
        stored = db.scalar(select(AttentionSignal).where(AttentionSignal.id == signal["id"]))
        assert stored is not None
        assert stored.status == "resolved"
    cleared = client.post("/department/attention/reconcile", headers=bearer(2))
    assert cleared.status_code == 200, cleared.text
    assert cleared.json() == []

    history = client.get("/department/attention?include_resolved=true", headers=bearer(2))
    assert history.status_code == 200
    assert len(history.json()) == 1
    assert history.json()[0]["status"] == "resolved"
    assert "нового значимого действия" in history.json()[0]["resolution_comment"]


def test_deadline_signal_survives_late_submission_and_requires_resolution_comment(
    client, bearer, sessions, monkeypatch
):
    starts_at = datetime(2027, 1, 1, 12, tzinfo=UTC)
    due_at = datetime(2027, 1, 5, 12, tzinfo=UTC)
    now = datetime(2027, 1, 6, 12, tzinfo=UTC)
    progress_id = create_assigned_stage(
        client, bearer, sessions, starts_at=starts_at, due_at=due_at
    )
    monkeypatch.setattr("backend.app.services.attention.workflow_now", lambda _db: now)

    created = client.post("/department/attention/reconcile", headers=bearer(2))
    assert created.status_code == 200, created.text
    signal = created.json()[0]
    assert signal["reason"] == "no_progress"

    with sessions() as db:
        db.add(
            AssignmentStageSubmission(
                stage_progress_id=progress_id,
                submitted_by_user_id=3,
                submitted_at=now,
                comment="Late submission",
            )
        )
        db.get(AssignmentStageProgress, progress_id).completed_at = now
        db.commit()
    late = client.post("/department/attention/reconcile", headers=bearer(2))
    assert late.status_code == 200, late.text
    assert len(late.json()) == 1
    assert late.json()[0]["id"] == signal["id"]
    assert late.json()[0]["reason"] == "deadline_missed"

    invalid = client.post(
        f"/department/attention/{signal['id']}/resolve",
        headers=bearer(2),
        json={"comment": "   "},
    )
    assert invalid.status_code == 422
    resolved = client.post(
        f"/department/attention/{signal['id']}/resolve",
        headers=bearer(2),
        json={"comment": "Student submitted the revised work and met with supervisor."},
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolved_by_user_id"] == 2
    assert resolved.json()["resolution_comment"].startswith("Student submitted")

    with sessions() as db:
        saved = db.get(AttentionSignal, signal["id"])
        assert saved is not None
        assert saved.status == "resolved"
        assert saved.resolution_type == "manual"


def test_department_head_cannot_resolve_another_departments_signal(
    client, bearer, sessions, monkeypatch
):
    starts_at = datetime(2027, 1, 1, 12, tzinfo=UTC)
    due_at = datetime(2027, 1, 5, 12, tzinfo=UTC)
    now = datetime(2027, 1, 6, 12, tzinfo=UTC)
    create_assigned_stage(client, bearer, sessions, starts_at=starts_at, due_at=due_at)
    monkeypatch.setattr("backend.app.services.attention.workflow_now", lambda _db: now)
    created = client.post("/department/attention/reconcile", headers=bearer(2))
    signal_id = created.json()[0]["id"]

    denied = client.post(
        f"/department/attention/{signal_id}/resolve",
        headers=bearer(7),
        json={"comment": "Not my department"},
    )
    assert denied.status_code == 404


def test_timely_submission_does_not_create_deadline_signal(client, bearer, sessions, monkeypatch):
    starts_at = datetime(2027, 1, 1, 12, tzinfo=UTC)
    due_at = datetime(2027, 1, 5, 12, tzinfo=UTC)
    now = datetime(2027, 1, 6, 12, tzinfo=UTC)
    progress_id = create_assigned_stage(
        client, bearer, sessions, starts_at=starts_at, due_at=due_at
    )
    with sessions() as db:
        db.add(
            AssignmentStageSubmission(
                stage_progress_id=progress_id,
                submitted_by_user_id=3,
                submitted_at=due_at,
                comment="On time",
            )
        )
        db.commit()
    monkeypatch.setattr("backend.app.services.attention.workflow_now", lambda _db: now)

    response = client.post("/department/attention/reconcile", headers=bearer(2))
    assert response.status_code == 200, response.text
    signals = response.json()
    assert [s for s in signals if s["kind"] == "deadline"] == []
    assert [s["kind"] for s in signals] == ["supervisor_deadline"]


def test_deadline_history_keeps_original_due_date_after_schedule_change(
    client, bearer, sessions, monkeypatch
):
    starts_at = datetime(2027, 1, 1, 12, tzinfo=UTC)
    original_due = datetime(2027, 1, 5, 12, tzinfo=UTC)
    now = datetime(2027, 1, 6, 12, tzinfo=UTC)
    progress_id = create_assigned_stage(
        client, bearer, sessions, starts_at=starts_at, due_at=original_due
    )
    monkeypatch.setattr("backend.app.services.attention.workflow_now", lambda _db: now)
    created = client.post("/department/attention/reconcile", headers=bearer(2))
    assert created.status_code == 200, created.text

    with sessions() as db:
        progress = db.get(AssignmentStageProgress, progress_id)
        progress.due_at = datetime(2027, 1, 12, 12, tzinfo=UTC)
        progress.individual_due_at = progress.due_at
        db.commit()
    history = client.get("/department/attention?include_resolved=true", headers=bearer(2))
    assert history.status_code == 200
    assert history.json()[0]["due_at"].startswith("2027-01-05T12:00:00")
