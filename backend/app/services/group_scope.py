"""Supervisor group scopes used to route application-expiration notifications."""

from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from backend.app.models import Student, StudyGroup, TeacherStudyGroup, User
from backend.app.services.locking import lock_participants
from backend.app.services.profiles import require_supervisor_profile


def supervisor_group_scope(db: Session, actor: User) -> dict[str, object]:
    """Return explicit group IDs and whether the default department-wide scope applies."""
    teacher = require_supervisor_profile(actor)
    group_ids = sorted(
        db.scalars(
            select(TeacherStudyGroup.study_group_id)
            .where(TeacherStudyGroup.teacher_id == teacher.id)
            .order_by(TeacherStudyGroup.study_group_id)
        )
    )
    return {"group_ids": group_ids, "all_department_groups": not group_ids}


def update_supervisor_group_scope(
    db: Session, actor: User, group_ids: list[int]
) -> dict[str, object]:
    """Replace the supervisor's selected groups after validating department membership."""
    lock_participants(db, actor)
    teacher = require_supervisor_profile(actor)
    requested = set(group_ids)
    if len(requested) != len(group_ids):
        raise HTTPException(status_code=422, detail="Duplicate group IDs are not allowed")
    valid = set(
        db.scalars(
            select(StudyGroup.id)
            .join(Student, Student.group_id == StudyGroup.id)
            .where(
                StudyGroup.id.in_(requested),
                Student.department_id == teacher.department_id,
            )
            .distinct()
        )
    )
    if valid != requested:
        raise HTTPException(
            status_code=422, detail="Every group must contain students in your department"
        )
    db.execute(delete(TeacherStudyGroup).where(TeacherStudyGroup.teacher_id == teacher.id))
    db.add_all(
        TeacherStudyGroup(teacher_id=teacher.id, study_group_id=group_id)
        for group_id in sorted(requested)
    )
    db.commit()
    return {
        "group_ids": sorted(requested),
        "all_department_groups": not requested,
    }
