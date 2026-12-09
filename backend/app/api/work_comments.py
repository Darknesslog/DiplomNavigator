from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from backend.app.dependencies import DbSession, require_roles
from backend.app.models import Assignment, User, UserRole, WorkComment
from backend.app.schemas.work_comments import (
    WorkCommentCreate,
    WorkCommentResponse,
    WorkCommentStatus,
)
from backend.app.services.accounts import check_department_scope
from backend.app.services.profiles import require_supervisor_profile

router = APIRouter(prefix="/works", tags=["work comments"])
Supervisor = Annotated[User, Depends(require_roles(UserRole.NAUCHRUK))]


def supervisor_work(db: DbSession, actor: User, assignment_id: int, *, lock: bool) -> Assignment:
    query = select(Assignment).where(
        Assignment.id == assignment_id,
        Assignment.supervisor_id == require_supervisor_profile(actor).id,
    )
    assignment = db.scalar(query.with_for_update() if lock else query)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return assignment


Participant = Annotated[User, Depends(require_roles(UserRole.NAUCHRUK, UserRole.STUDENT))]
Manager = Annotated[User, Depends(require_roles(UserRole.ZAVKAF, UserRole.ADMIN))]


@router.get("/{assignment_id}/comments/status", response_model=WorkCommentStatus)
def comment_status(assignment_id: int, db: DbSession, actor: Manager):
    assignment = db.get(Assignment, assignment_id)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    check_department_scope(actor, assignment.topic.department_id)
    has_comments = select(WorkComment.id).where(WorkComment.assignment_id == assignment_id).exists()
    return WorkCommentStatus(has_comments=db.scalar(select(has_comments)))


@router.get("/{assignment_id}/comments", response_model=list[WorkCommentResponse])
def comments(assignment_id: int, db: DbSession, actor: Participant):
    if actor.role == UserRole.STUDENT:
        assignment = db.get(Assignment, assignment_id)
        if assignment is None or actor.student is None or assignment.student_id != actor.student.id:
            raise HTTPException(status_code=404, detail="Assignment not found")
    else:
        supervisor_work(db, actor, assignment_id, lock=False)
    return db.scalars(select(WorkComment).where(
        WorkComment.assignment_id == assignment_id
    ).order_by(WorkComment.id)).all()


@router.post("/{assignment_id}/comments", response_model=WorkCommentResponse, status_code=201)
def add_comment(assignment_id: int, data: WorkCommentCreate, db: DbSession, actor: Supervisor):
    assignment = supervisor_work(db, actor, assignment_id, lock=True)
    comment = WorkComment(assignment_id=assignment.id, author_id=actor.id, body=data.body)
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment
