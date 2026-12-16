from pathlib import PureWindowsPath
from typing import Annotated
from urllib.parse import quote
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import insert, select

from backend.app.dependencies import DbSession, require_roles
from backend.app.models import Assignment, Attachment, User, UserRole
from backend.app.models.misc import AttachmentChunk
from backend.app.schemas.work_files import WorkFileResponse
from backend.app.services.profiles import require_supervisor_profile

router = APIRouter(prefix="/works", tags=["work files"])
Participant = Annotated[User, Depends(require_roles(UserRole.STUDENT, UserRole.NAUCHRUK))]
Student = Annotated[User, Depends(require_roles(UserRole.STUDENT))]


def check_participant(db: DbSession, actor: User, assignment_id: int, *, lock: bool = False):
    query = select(Assignment).where(Assignment.id == assignment_id)
    if actor.role == UserRole.STUDENT:
        if actor.student is None:
            raise HTTPException(404, "Assignment not found")
        query = query.where(Assignment.student_id == actor.student.id)
    else:
        query = query.where(Assignment.supervisor_id == require_supervisor_profile(actor).id)
    if db.scalar(query.with_for_update() if lock else query) is None:
        raise HTTPException(404, "Assignment not found")


@router.get("/{assignment_id}/files", response_model=list[WorkFileResponse])
def list_files(assignment_id: int, db: DbSession, actor: Participant):
    check_participant(db, actor, assignment_id)
    return db.scalars(
        select(Attachment).where(Attachment.assignment_id == assignment_id).order_by(Attachment.id)
    ).all()


@router.post("/{assignment_id}/files", response_model=WorkFileResponse, status_code=201)
def upload_file(assignment_id: int, file: UploadFile, db: DbSession, actor: Student):
    check_participant(db, actor, assignment_id, lock=True)
    name = PureWindowsPath(file.filename or "").name
    if not name or len(name) > 255 or any(ord(char) < 32 for char in name):
        raise HTTPException(422, "Invalid file name")
    attachment = Attachment(
        assignment_id=assignment_id,
        original_name=name,
        storage_key=uuid4().hex,
        mime_type="application/octet-stream",
        uploaded_by_user_id=actor.id,
        size_bytes=0,
    )
    db.add(attachment)
    db.flush()
    position = 0
    while chunk := file.file.read(1024 * 1024):
        db.execute(
            insert(AttachmentChunk).values(
                attachment_id=attachment.id, position=position, content=chunk
            )
        )
        attachment.size_bytes += len(chunk)
        position += 1
    db.commit()
    db.refresh(attachment)
    return attachment


@router.get("/{assignment_id}/files/{file_id}", response_class=StreamingResponse)
def download_file(assignment_id: int, file_id: int, db: DbSession, actor: Participant):
    check_participant(db, actor, assignment_id)
    attachment = db.scalar(
        select(Attachment).where(
            Attachment.id == file_id, Attachment.assignment_id == assignment_id
        )
    )
    if attachment is None:
        raise HTTPException(404, "File not found")
    query = (
        select(AttachmentChunk.content)
        .where(AttachmentChunk.attachment_id == file_id)
        .order_by(AttachmentChunk.position)
        .execution_options(yield_per=1)
    )
    return StreamingResponse(
        iter(db.scalars(query)),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''"
            + quote(attachment.original_name, safe=""),
            "Content-Length": str(attachment.size_bytes),
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
