from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from backend.app.models import Notification
from backend.app.models.enums import NotificationKind


def record_notification(
    db: Session,
    *,
    user_id: int,
    kind: NotificationKind,
    title: str,
    body: str | None,
    payload: dict[str, Any],
    created_at: datetime,
) -> None:
    """Enqueue a recipient event in the caller's domain transaction."""
    db.add(Notification(
        user_id=user_id, kind=kind, title=title, body=body, payload=payload,
        created_at=created_at, is_read=False,
    ))
