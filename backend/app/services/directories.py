"""Read-only directory and recipient queries used by lightweight HTTP routes."""

from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from backend.app.models import AcademicPeriod, Notification, StudyGroup


def recipient_notifications(
    db: Session, user_id: int, offset: int, limit: int
) -> list[Notification]:
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.id.desc())
            .offset(offset)
            .limit(limit)
        )
    )


def mark_notification_read(db: Session, user_id: int, notification_id: int) -> Notification:
    row = db.scalar(
        update(Notification)
        .where(Notification.id == notification_id, Notification.user_id == user_id)
        .values(is_read=True, read_at=func.coalesce(Notification.read_at, func.now()))
        .returning(Notification)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    db.commit()
    return row


def study_groups(db: Session, offset: int, limit: int) -> list[StudyGroup]:
    return list(db.scalars(select(StudyGroup).order_by(StudyGroup.id).offset(offset).limit(limit)))


def academic_periods(db: Session, offset: int, limit: int) -> list[AcademicPeriod]:
    return list(
        db.scalars(select(AcademicPeriod).order_by(AcademicPeriod.id).offset(offset).limit(limit))
    )
