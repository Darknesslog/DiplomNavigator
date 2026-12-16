"""Scoped database projections for dashboard and application screens."""

from collections import defaultdict

from fastapi import HTTPException
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.models import (
    Application,
    ApplicationStatus,
    Assignment,
    AssignmentStatus,
    Department,
    Student,
    Teacher,
    Topic,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.schemas.application import StudentApplicationResponse
from backend.app.schemas.dashboard import (
    AssignmentDetail,
    DepartmentSupervisorWorkload,
    HeadDashboard,
    StudentDetail,
    SupervisorDashboard,
    SupervisorWorkload,
    TopicCounts,
    WorkloadStudent,
)
from backend.app.schemas.presentation import STAGE_LABELS, StudentSummary
from backend.app.schemas.supervisor import ProgressHistoryEntry
from backend.app.services.accounts import check_department_scope, require_department
from backend.app.services.profiles import require_supervisor_profile


def application_query() -> Select[tuple[Application]]:
    """Load only the relationships needed by the public application contract."""
    return select(Application).options(
        selectinload(Application.student).selectinload(Student.user),
        selectinload(Application.student).selectinload(Student.group),
        selectinload(Application.topic),
    )


def assignment_query() -> Select[tuple[Assignment]]:
    """Load students and topic cards together to avoid a query per row."""
    return select(Assignment).options(
        selectinload(Assignment.student).selectinload(Student.user),
        selectinload(Assignment.student).selectinload(Student.group),
        selectinload(Assignment.topic),
        selectinload(Assignment.progress_history),
        selectinload(Assignment.stage_progress),
    )


def assignment_progress_history(
    db: Session, actor: User, assignment_id: int
) -> list[ProgressHistoryEntry]:
    """Read history only within the caller's assignment/department scope."""
    statement = select(Assignment).join(Assignment.topic).where(Assignment.id == assignment_id)
    if actor.role == UserRole.STUDENT:
        if actor.student is None:
            raise HTTPException(status_code=409, detail="Student profile is required")
        statement = statement.where(Assignment.student_id == actor.student.id)
    elif actor.role == UserRole.NAUCHRUK:
        teacher = require_supervisor_profile(actor)
        statement = statement.where(Assignment.supervisor_id == teacher.id)
    elif actor.role == UserRole.ZAVKAF:
        teacher = require_supervisor_profile(actor)
        statement = statement.where(Topic.department_id == teacher.department_id)
    elif actor.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Insufficient role")
    assignment = db.scalar(statement.options(selectinload(Assignment.progress_history)))
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return [ProgressHistoryEntry.model_validate(event) for event in assignment.progress_history]


def visible_applications(
    db: Session,
    actor: User,
    status_filter: ApplicationStatus | None,
    offset: int,
    limit: int,
) -> list[StudentApplicationResponse]:
    """Students see their own requests; supervisors own topics; heads their department."""
    statement = application_query().join(Application.topic)
    if actor.role == UserRole.STUDENT:
        if actor.student is None:
            raise HTTPException(status_code=409, detail="Student profile is required")
        statement = statement.where(Application.student_id == actor.student.id)
    elif actor.role == UserRole.NAUCHRUK:
        teacher = require_supervisor_profile(actor)
        statement = statement.where(Topic.supervisor_id == teacher.id)
    elif actor.role == UserRole.ZAVKAF:
        teacher = require_supervisor_profile(actor)
        statement = statement.where(Topic.department_id == teacher.department_id)
    elif actor.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Insufficient role")
    if status_filter is not None:
        statement = statement.where(Application.status == status_filter)
    return [
        StudentApplicationResponse.model_validate(row)
        for row in db.scalars(
            statement.order_by(Application.created_at.desc(), Application.id.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


def supervisor_assignments(
    db: Session,
    actor: User,
    offset: int,
    limit: int,
    status_filter: AssignmentStatus | None = None,
) -> list[AssignmentDetail]:
    """Read only assignments owned by the caller, including completed history."""
    teacher = require_supervisor_profile(actor)
    statement = assignment_query().where(Assignment.supervisor_id == teacher.id)
    if status_filter is not None:
        statement = statement.where(Assignment.status == status_filter)
    return [
        AssignmentDetail.model_validate(row)
        for row in db.scalars(
            statement.order_by(Assignment.assigned_at.desc(), Assignment.id.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


def student_assignments(
    db: Session,
    actor: User,
    offset: int,
    limit: int,
) -> list[AssignmentDetail]:
    """Read the current student's assignments and progress."""
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    statement = assignment_query().where(Assignment.student_id == actor.student.id)
    return [
        AssignmentDetail.model_validate(row)
        for row in db.scalars(
            statement.order_by(Assignment.assigned_at.desc(), Assignment.id.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


def supervisor_assignment(db: Session, actor: User, assignment_id: int) -> AssignmentDetail:
    """Use an ownership-filtered lookup; other supervisors' IDs are not disclosed."""
    teacher = require_supervisor_profile(actor)
    row = db.scalar(
        assignment_query().where(
            Assignment.id == assignment_id, Assignment.supervisor_id == teacher.id
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return AssignmentDetail.model_validate(row)


def supervisor_students(
    db: Session,
    actor: User,
    offset: int,
    limit: int,
) -> list[StudentSummary]:
    """List students with a noncancelled assignment to this supervisor."""
    teacher = require_supervisor_profile(actor)
    owned_students = select(Assignment.student_id).where(
        Assignment.supervisor_id == teacher.id,
        Assignment.status != AssignmentStatus.CANCELLED,
    )
    statement = (
        select(Student)
        .where(Student.id.in_(owned_students))
        .options(selectinload(Student.user), selectinload(Student.group))
    )
    return [
        StudentSummary.model_validate(row)
        for row in db.scalars(statement.order_by(Student.id).offset(offset).limit(limit))
    ]


def supervisor_student(db: Session, actor: User, student_id: int) -> StudentDetail:
    """Never return assignments belonging to a different supervisor on a student card."""
    teacher = require_supervisor_profile(actor)
    rows = list(
        db.scalars(
            assignment_query()
            .where(
                Assignment.student_id == student_id,
                Assignment.supervisor_id == teacher.id,
                Assignment.status != AssignmentStatus.CANCELLED,
            )
            .order_by(Assignment.assigned_at.desc(), Assignment.id.desc())
        )
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Student not found")
    student = rows[0].student
    department = db.get(Department, student.department_id) if student.department_id else None
    return StudentDetail(
        **StudentSummary.model_validate(student).model_dump(exclude={"full_name"}),
        department_name=department.name if department else None,
        assignments=[AssignmentDetail.model_validate(row) for row in rows],
    )


def workload_query() -> Select[tuple[Teacher, int, int]]:
    """Calculate actual and planned load while retaining supervisors with zero load."""
    loads = (
        select(
            Assignment.supervisor_id,
            func.count(Assignment.id).label("current_load"),
        )
        .where(Assignment.status == AssignmentStatus.ACTIVE)
        .group_by(Assignment.supervisor_id)
        .subquery()
    )
    plans = (
        select(
            Topic.supervisor_id,
            func.sum(Topic.max_students).label("planned_load"),
        )
        .where(
            Topic.status.in_(
                (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
            )
        )
        .group_by(Topic.supervisor_id)
        .subquery()
    )
    return (
        select(
            Teacher,
            func.coalesce(loads.c.current_load, 0),
            func.coalesce(plans.c.planned_load, 0),
        )
        .outerjoin(loads, loads.c.supervisor_id == Teacher.id)
        .outerjoin(plans, plans.c.supervisor_id == Teacher.id)
        .join(Teacher.user)
        .where(
            User.role.in_((UserRole.NAUCHRUK, UserRole.ZAVKAF)),
            User.is_active.is_(True),
        )
        .options(selectinload(Teacher.user), selectinload(Teacher.department))
    )


def workload_card(teacher: Teacher, load: int, planned_load: int) -> SupervisorWorkload:
    """Build workload cards without exposing internal account fields."""
    user = teacher.user
    return SupervisorWorkload(
        supervisor_id=teacher.id,
        user_id=user.id,
        full_name=" ".join(
            part for part in (user.last_name, user.first_name, user.middle_name) if part
        ),
        email=user.email,
        department_id=teacher.department_id,
        department_name=teacher.department.name,
        current_load=load,
        planned_load=planned_load,
        max_students=teacher.max_students,
        available_places=max(0, teacher.max_students - load),
        planned_over_limit=planned_load > teacher.max_students,
    )


def scoped_department(db: Session, actor: User, requested_id: int | None) -> Department:
    """Heads are fixed to their department; admins must explicitly select one."""
    if actor.role == UserRole.ADMIN:
        if requested_id is None:
            raise HTTPException(status_code=422, detail="department_id is required for admins")
        return require_department(db, requested_id)
    teacher = require_supervisor_profile(actor)
    target_id = teacher.department_id if requested_id is None else requested_id
    check_department_scope(actor, target_id)
    return require_department(db, target_id)


def department_workload(
    db: Session,
    actor: User,
    department_id: int | None,
    offset: int,
    limit: int,
    include_students: bool,
) -> list[DepartmentSupervisorWorkload]:
    """Return a bounded workload table in the head's authorized department."""
    department = scoped_department(db, actor, department_id)
    rows = db.execute(
        workload_query()
        .where(Teacher.department_id == department.id)
        .order_by(Teacher.id)
        .offset(offset)
        .limit(limit)
    ).all()
    students: dict[int, list[WorkloadStudent]] = defaultdict(list)
    if include_students and rows:
        assignments = (
            select(Assignment)
            .join(Assignment.topic)
            .where(
                Assignment.supervisor_id.in_([teacher.id for teacher, _, _ in rows]),
                Assignment.status == AssignmentStatus.ACTIVE,
                Topic.department_id == department.id,
            )
            .options(
                selectinload(Assignment.student).selectinload(Student.user),
                selectinload(Assignment.student).selectinload(Student.group),
                selectinload(Assignment.topic),
                selectinload(Assignment.stage_progress),
            )
            .order_by(Assignment.student_id, Assignment.id)
        )
        for assignment in db.scalars(assignments):
            student = StudentSummary.model_validate(assignment.student)
            readiness = assignment.readiness_percent
            students[assignment.supervisor_id].append(
                WorkloadStudent(
                    id=student.id,
                    full_name=student.full_name,
                    group_name=student.group_name,
                    topic_title=assignment.topic.title,
                    progress_percent=(
                        assignment.progress_percent if readiness is None else readiness
                    ),
                    current_stage_label=STAGE_LABELS[assignment.current_stage],
                )
            )
    return [
        DepartmentSupervisorWorkload(
            **workload_card(teacher, load, planned_load).model_dump(),
            students=students[teacher.id],
        )
        for teacher, load, planned_load in rows
    ]


def supervisor_dashboard(db: Session, actor: User) -> SupervisorDashboard:
    """Aggregate the supervisor's own persisted records without changing state."""
    teacher = require_supervisor_profile(actor)
    workload = db.execute(workload_query().where(Teacher.id == teacher.id)).one()
    _, load, planned_load = workload
    topics = db.scalar(select(func.count(Topic.id)).where(Topic.supervisor_id == teacher.id)) or 0
    students = (
        db.scalar(
            select(func.count(func.distinct(Assignment.student_id))).where(
                Assignment.supervisor_id == teacher.id,
                Assignment.status != AssignmentStatus.CANCELLED,
            )
        )
        or 0
    )
    pending = (
        db.scalar(
            select(func.count(Application.id))
            .join(Application.topic)
            .where(
                Topic.supervisor_id == teacher.id, Application.status == ApplicationStatus.PENDING
            )
        )
        or 0
    )
    return SupervisorDashboard(
        **workload_card(teacher, load, planned_load).model_dump(),
        topics_count=topics,
        students_count=students,
        pending_applications=pending,
        recent_applications=visible_applications(db, actor, None, 0, 5),
        recent_assignments=supervisor_assignments(db, actor, 0, 5),
    )


def head_dashboard(db: Session, actor: User, department_id: int | None) -> HeadDashboard:
    """Aggregate a single authorized department; counts are independent of pagination."""
    department = scoped_department(db, actor, department_id)
    workload = [
        workload_card(teacher, load, planned_load)
        for teacher, load, planned_load in db.execute(
            workload_query().where(Teacher.department_id == department.id)
        )
    ]
    students = (
        db.scalar(
            select(func.count(Student.id))
            .join(Student.user)
            .where(
                Student.department_id == department.id,
                User.role == UserRole.STUDENT,
                User.is_active.is_(True),
            )
        )
        or 0
    )
    topic_counts = dict(
        db.execute(
            select(Topic.status, func.count(Topic.id))
            .where(Topic.department_id == department.id)
            .group_by(Topic.status)
        ).all()
    )
    pending = (
        db.scalar(
            select(func.count(Application.id))
            .join(Application.topic)
            .where(
                Topic.department_id == department.id,
                Application.status == ApplicationStatus.PENDING,
            )
        )
        or 0
    )
    active = (
        db.scalar(
            select(func.count(Assignment.id))
            .join(Assignment.topic)
            .where(
                Topic.department_id == department.id, Assignment.status == AssignmentStatus.ACTIVE
            )
        )
        or 0
    )
    return HeadDashboard(
        department_id=department.id,
        department_name=department.name,
        students_count=students,
        supervisors_count=len(workload),
        active_assignments=active,
        pending_applications=pending,
        topics=TopicCounts(**topic_counts),
        current_load=sum(item.current_load for item in workload),
        planned_load=sum(item.planned_load for item in workload),
        max_students=sum(item.max_students for item in workload),
        available_places=sum(item.available_places for item in workload),
    )
