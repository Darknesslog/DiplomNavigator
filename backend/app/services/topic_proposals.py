"""Student topic proposals, invited classmates, and atomic department decisions."""

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from backend.app.models import (
    AcademicPeriod,
    Application,
    ApplicationStatus,
    Assignment,
    AssignmentStatus,
    Notification,
    PeriodStatus,
    Student,
    StudyGroup,
    Teacher,
    TeacherProgram,
    Topic,
    TopicProposal,
    TopicProposalHistory,
    TopicProposalInvitation,
    TopicProposalInvitationStatus,
    TopicProposalStatus,
    TopicSource,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.models.enums import NotificationKind
from backend.app.schemas.topic_proposal import (
    TopicProposalCandidate,
    TopicProposalCreate,
    TopicProposalDecision,
    TopicProposalHistoryResponse,
    TopicProposalInvitationDecision,
    TopicProposalInvitationResponse,
    TopicProposalOptions,
    TopicProposalParticipantResponse,
    TopicProposalPeriodOption,
    TopicProposalResponse,
    TopicProposalSupervisorOption,
    TopicProposalUpdate,
)
from backend.app.services.assignment_records import new_assignment
from backend.app.services.locking import lock_participants
from backend.app.services.workflow import (
    check_assignment_availability,
    check_assignment_student,
    commit_workflow,
    require_available_supervisor,
    withdraw_other_applications,
    workflow_now,
)


def _full_name(user: User) -> str:
    return " ".join(part for part in (user.last_name, user.first_name, user.middle_name) if part)


def _proposal_load_options():
    return (
        selectinload(TopicProposal.student).joinedload(Student.user),
        selectinload(TopicProposal.student).joinedload(Student.group),
        joinedload(TopicProposal.preferred_supervisor).joinedload(Teacher.user),
        selectinload(TopicProposal.invitations)
        .joinedload(TopicProposalInvitation.student)
        .joinedload(Student.user),
        selectinload(TopicProposal.invitations)
        .joinedload(TopicProposalInvitation.student)
        .joinedload(Student.group),
        selectinload(TopicProposal.history).joinedload(TopicProposalHistory.changed_by),
    )


def _proposal_response(proposal: TopicProposal) -> TopicProposalResponse:
    return TopicProposalResponse(
        id=proposal.id,
        student_id=proposal.student_id,
        student_name=_full_name(proposal.student.user),
        student_group=proposal.student.group.name,
        period_id=proposal.period_id,
        program_code=proposal.program_code,
        preferred_supervisor_id=proposal.preferred_supervisor_id,
        preferred_supervisor_name=(
            _full_name(proposal.preferred_supervisor.user)
            if proposal.preferred_supervisor is not None
            else None
        ),
        title=proposal.title,
        description=proposal.description,
        category=proposal.category,
        student_motivation=proposal.student_motivation,
        max_students=proposal.max_students,
        status=proposal.status,
        created_at=proposal.created_at,
        decided_at=proposal.decided_at,
        decision_comment=proposal.decision_comment,
        topic_id=proposal.topic_id,
        participants=[
            TopicProposalParticipantResponse(
                student_id=invite.student_id,
                full_name=_full_name(invite.student.user),
                group_name=invite.student.group.name,
                status=invite.status,
                responded_at=invite.responded_at,
            )
            for invite in proposal.invitations
        ],
        history=[
            TopicProposalHistoryResponse(
                action=entry.action,
                changed_by_name=(
                    _full_name(entry.changed_by) if entry.changed_by is not None else None
                ),
                comment=entry.comment,
                created_at=entry.created_at,
            )
            for entry in proposal.history
        ],
    )


def _invitation_response(
    invitation: TopicProposalInvitation,
) -> TopicProposalInvitationResponse:
    proposal = invitation.proposal
    return TopicProposalInvitationResponse(
        invitation_id=invitation.id,
        proposal_id=proposal.id,
        proposer_name=_full_name(proposal.student.user),
        proposer_group=proposal.student.group.name,
        title=proposal.title,
        description=proposal.description,
        student_motivation=proposal.student_motivation,
        max_students=proposal.max_students,
        proposal_status=proposal.status,
        invitation_status=invitation.status,
        created_at=invitation.created_at,
        responded_at=invitation.responded_at,
        decision_comment=proposal.decision_comment,
    )


def _load_proposal(db: Session, proposal_id: int) -> TopicProposal:
    proposal = db.scalar(
        select(TopicProposal)
        .where(TopicProposal.id == proposal_id)
        .options(*_proposal_load_options())
        .execution_options(populate_existing=True)
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Topic proposal not found")
    return proposal


def _eligible_student_query(department_id: int, program_code: str | None):
    has_assignment = select(Assignment.id).where(
        Assignment.student_id == Student.id,
        Assignment.status == AssignmentStatus.ACTIVE,
    )
    return (
        select(Student, User, StudyGroup)
        .join(User, User.id == Student.user_id)
        .join(StudyGroup, StudyGroup.id == Student.group_id)
        .where(
            Student.department_id == department_id,
            StudyGroup.program_code == program_code,
            User.role == UserRole.STUDENT,
            User.is_active.is_(True),
            ~has_assignment.exists(),
        )
    )


def _supervisor_options(
    db: Session, department_id: int, program_code: str | None
) -> list[TopicProposalSupervisorOption]:
    supervisor_query = (
        select(Teacher, User)
        .join(User, User.id == Teacher.user_id)
        .where(
            Teacher.department_id == department_id,
            User.role.in_((UserRole.NAUCHRUK, UserRole.ZAVKAF)),
            User.is_active.is_(True),
            Teacher.is_available.is_(True),
        )
    )
    if program_code is not None:
        supervisor_query = supervisor_query.where(
            Teacher.id.in_(
                select(TeacherProgram.teacher_id).where(TeacherProgram.program_code == program_code)
            )
        )
    supervisors = db.execute(supervisor_query.order_by(User.last_name, User.first_name))
    return [
        TopicProposalSupervisorOption(
            supervisor_id=teacher.id,
            full_name=_full_name(user),
            academic_degree=teacher.academic_degree,
            position=teacher.position,
        )
        for teacher, user in supervisors
    ]


def topic_proposal_options(db: Session, actor: User) -> TopicProposalOptions:
    """Return only open periods, qualified supervisors, and eligible classmates."""
    student = actor.student
    if student is None or student.department_id is None:
        raise HTTPException(status_code=409, detail="Student department is required")
    program_code = student.group.program_code
    periods = list(
        db.scalars(
            select(AcademicPeriod)
            .where(AcademicPeriod.status == PeriodStatus.OPEN)
            .order_by(AcademicPeriod.starts_on.desc(), AcademicPeriod.id)
        )
    )
    classmates = db.execute(
        _eligible_student_query(student.department_id, program_code)
        .where(Student.id != student.id)
        .order_by(User.last_name, User.first_name, Student.id)
    )
    return TopicProposalOptions(
        periods=[
            TopicProposalPeriodOption(period_id=period.id, name=period.name) for period in periods
        ],
        supervisors=_supervisor_options(db, student.department_id, program_code),
        classmates=[
            TopicProposalCandidate(
                student_id=student_row.id,
                full_name=_full_name(user),
                group_name=group.name,
            )
            for student_row, user, group in classmates
        ],
    )


def topic_proposal_supervisors(
    db: Session, actor: User, proposal_id: int
) -> list[TopicProposalSupervisorOption]:
    """Return qualified supervisor choices to a manager reviewing this proposal."""
    proposal = _load_proposal(db, proposal_id)
    _check_manager_scope(actor, proposal.department_id)
    return _supervisor_options(db, proposal.department_id, proposal.program_code)


def _validate_preferred_supervisor(
    db: Session,
    supervisor_id: int,
    department_id: int,
    program_code: str | None,
) -> Teacher:
    supervisor = require_available_supervisor(db.get(Teacher, supervisor_id))
    if supervisor.department_id != department_id:
        raise HTTPException(
            status_code=409, detail="Preferred supervisor is outside the department"
        )
    if (
        program_code is not None
        and db.get(TeacherProgram, (supervisor.id, program_code)) is None
    ):
        raise HTTPException(
            status_code=422, detail="Preferred supervisor does not advise this program"
        )
    return supervisor


def create_topic_proposal(
    db: Session, actor: User, data: TopicProposalCreate
) -> TopicProposalResponse:
    """Persist a proposal and send explicit, response-tracked invitations."""
    if actor.student is None or actor.student.department_id is None:
        raise HTTPException(status_code=409, detail="Student department is required")
    student_id = actor.student.id
    participant_ids = set(data.teammate_student_ids) | {student_id}
    lock_participants(
        db,
        actor,
        student_ids=participant_ids,
        teacher_ids=(
            [data.preferred_supervisor_id] if data.preferred_supervisor_id is not None else []
        ),
    )

    student = db.get(Student, student_id)
    if student is None or student.department_id is None:
        raise HTTPException(status_code=409, detail="Student department is required")
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == data.period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=404, detail="Academic period not found")
    if period.status != PeriodStatus.OPEN:
        raise HTTPException(status_code=409, detail="Topic proposals are closed for this period")
    program_code = student.group.program_code

    if data.preferred_supervisor_id is not None:
        _validate_preferred_supervisor(
            db, data.preferred_supervisor_id, student.department_id, program_code
        )

    eligible = (
        list(
            db.execute(
                _eligible_student_query(student.department_id, program_code).where(
                    Student.id.in_(data.teammate_student_ids)
                )
            )
        )
        if data.teammate_student_ids
        else []
    )
    if len(eligible) != len(data.teammate_student_ids):
        raise HTTPException(
            status_code=409,
            detail="Every invited classmate must be active, unassigned, and in the same department and program",
        )
    if (
        db.scalar(
            select(Assignment.id).where(
                Assignment.student_id == student.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        is not None
    ):
        raise HTTPException(status_code=409, detail="Student already has an active assignment")

    proposal = TopicProposal(
        student_id=student.id,
        period_id=period.id,
        department_id=student.department_id,
        program_code=program_code,
        preferred_supervisor_id=data.preferred_supervisor_id,
        title=data.title,
        description=data.description,
        category=data.category,
        student_motivation=data.student_motivation,
        max_students=data.max_students,
        status=TopicProposalStatus.PENDING,
    )
    proposal.history.append(
        TopicProposalHistory(
            action="submitted",
            changed_by_user_id=actor.id,
            comment="Предложение отправлено на рассмотрение",
        )
    )
    proposal.invitations.extend(
        TopicProposalInvitation(
            student_id=teammate_id,
            status=TopicProposalInvitationStatus.PENDING,
        )
        for teammate_id in data.teammate_student_ids
    )
    db.add(proposal)
    db.flush()
    now = workflow_now(db)
    for _student_row, user, _group in eligible:
        db.add(
            Notification(
                user_id=user.id,
                kind=NotificationKind.TOPIC_PROPOSAL_INVITATION,
                title="Приглашение в команду темы",
                body=f"Студент {_full_name(student.user)} приглашает вас работать над темой «{proposal.title}».",
                payload={"proposal_id": proposal.id},
                created_at=now,
                is_read=False,
            )
        )
    head_user_ids = db.scalars(
        select(Teacher.user_id)
        .join(User, User.id == Teacher.user_id)
        .where(
            Teacher.department_id == student.department_id,
            User.role == UserRole.ZAVKAF,
            User.is_active.is_(True),
        )
    )
    for user_id in head_user_ids:
        db.add(
            Notification(
                user_id=user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_SUBMITTED,
                title="Новое предложение темы",
                body=f"Студент {_full_name(student.user)} предложил тему «{proposal.title}».",
                payload={"proposal_id": proposal.id},
                created_at=now,
                is_read=False,
            )
        )
    commit_workflow(db)
    return _proposal_response(_load_proposal(db, proposal.id))


def my_topic_proposals(db: Session, actor: User) -> list[TopicProposalResponse]:
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    proposals = db.scalars(
        select(TopicProposal)
        .where(TopicProposal.student_id == actor.student.id)
        .options(*_proposal_load_options())
        .order_by(TopicProposal.created_at.desc(), TopicProposal.id.desc())
    )
    return [_proposal_response(proposal) for proposal in proposals]


def topic_proposal_invitations(db: Session, actor: User) -> list[TopicProposalInvitationResponse]:
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    invitations = db.scalars(
        select(TopicProposalInvitation)
        .join(TopicProposal, TopicProposal.id == TopicProposalInvitation.proposal_id)
        .where(TopicProposalInvitation.student_id == actor.student.id)
        .options(
            joinedload(TopicProposalInvitation.proposal)
            .joinedload(TopicProposal.student)
            .joinedload(Student.user),
            joinedload(TopicProposalInvitation.proposal)
            .joinedload(TopicProposal.student)
            .joinedload(Student.group),
        )
        .order_by(TopicProposalInvitation.created_at.desc(), TopicProposalInvitation.id.desc())
    )
    return [_invitation_response(invitation) for invitation in invitations]


def list_topic_proposals(
    db: Session, actor: User, proposal_status: TopicProposalStatus | None
) -> list[TopicProposalResponse]:
    if actor.role not in (UserRole.ADMIN, UserRole.ZAVKAF):
        raise HTTPException(status_code=403, detail="Department manager role is required")
    statement = select(TopicProposal)
    if actor.role == UserRole.ZAVKAF:
        if actor.teacher is None:
            raise HTTPException(status_code=409, detail="Department profile is required")
        statement = statement.where(TopicProposal.department_id == actor.teacher.department_id)
    if proposal_status is not None:
        statement = statement.where(TopicProposal.status == proposal_status)
    proposals = db.scalars(
        statement.options(*_proposal_load_options()).order_by(
            TopicProposal.created_at.desc(), TopicProposal.id.desc()
        )
    )
    return [_proposal_response(proposal) for proposal in proposals]


def decide_topic_proposal(
    db: Session,
    actor: User,
    proposal_id: int,
    data: TopicProposalDecision,
) -> TopicProposalResponse:
    """Approve into a published topic, request changes, or reject with an audit trail."""
    outcome = data.resolved_decision
    reference = _load_proposal(db, proposal_id)
    invited_student_ids = [invite.student_id for invite in reference.invitations]
    teacher_ids = (
        [data.supervisor_id]
        if outcome == TopicProposalStatus.APPROVED and data.supervisor_id is not None
        else []
    )
    lock_participants(
        db,
        actor,
        student_ids=[reference.student_id, *invited_student_ids],
        teacher_ids=teacher_ids,
    )
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == reference.period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=409, detail="Proposal period is no longer available")
    proposal = db.scalar(
        select(TopicProposal)
        .where(TopicProposal.id == proposal_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Topic proposal not found")
    _check_manager_scope(actor, proposal.department_id)
    if proposal.status != TopicProposalStatus.PENDING:
        raise HTTPException(status_code=409, detail="Topic proposal has already been decided")
    invitations = list(
        db.scalars(
            select(TopicProposalInvitation)
            .where(TopicProposalInvitation.proposal_id == proposal.id)
            .order_by(TopicProposalInvitation.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    now = workflow_now(db)
    if outcome == TopicProposalStatus.CHANGES_REQUESTED:
        proposal.status = TopicProposalStatus.CHANGES_REQUESTED
        proposal.decided_by_user_id = actor.id
        proposal.decided_at = now
        proposal.decision_comment = data.comment
        proposal.history.append(
            TopicProposalHistory(
                action="changes_requested",
                changed_by_user_id=actor.id,
                comment=data.comment,
            )
        )
        db.add(
            Notification(
                user_id=proposal.student.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                title="Предложение темы отправлено на доработку",
                body=data.comment,
                payload={"proposal_id": proposal.id, "decision": "changes_requested"},
                created_at=now,
                is_read=False,
            )
        )
        commit_workflow(db)
        return _proposal_response(_load_proposal(db, proposal.id))
    if outcome == TopicProposalStatus.REJECTED:
        proposal.status = TopicProposalStatus.REJECTED
        proposal.decided_by_user_id = actor.id
        proposal.decided_at = now
        proposal.decision_comment = data.comment
        proposal.history.append(
            TopicProposalHistory(
                action="rejected",
                changed_by_user_id=actor.id,
                comment=data.comment,
            )
        )
        for invitation in invitations:
            if invitation.status == TopicProposalInvitationStatus.PENDING:
                invitation.status = TopicProposalInvitationStatus.CANCELLED
                invitation.responded_at = now
            db.add(
                Notification(
                    user_id=invitation.student.user_id,
                    kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                    title="Предложение темы отклонено",
                    body=data.comment,
                    payload={"proposal_id": proposal.id},
                    created_at=now,
                    is_read=False,
                )
            )
        db.add(
            Notification(
                user_id=proposal.student.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                title="Предложение темы отклонено",
                body=data.comment,
                payload={"proposal_id": proposal.id},
                created_at=now,
                is_read=False,
            )
        )
        commit_workflow(db)
        return _proposal_response(_load_proposal(db, proposal.id))

    if data.supervisor_id is None:
        raise HTTPException(status_code=422, detail="Supervisor is required for approval")
    accepted_ids = [
        invite.student_id
        for invite in invitations
        if invite.status == TopicProposalInvitationStatus.ACCEPTED
    ]
    assigned_student_ids = [proposal.student_id, *accepted_ids]
    if len(assigned_student_ids) > proposal.max_students:
        raise HTTPException(
            status_code=409,
            detail="Confirmed participants exceed the proposed topic capacity",
        )
    students = list(
        db.scalars(
            select(Student)
            .where(Student.id.in_(assigned_student_ids))
            .order_by(Student.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    if len(students) != len(assigned_student_ids):
        raise HTTPException(status_code=409, detail="A proposed participant is unavailable")
    for participant in students:
        if (
            not participant.user.is_active
            or participant.user.role != UserRole.STUDENT
            or participant.department_id != proposal.department_id
            or participant.group.program_code != proposal.program_code
        ):
            raise HTTPException(
                status_code=409,
                detail="A confirmed participant no longer matches the proposal's department and program",
            )
        check_assignment_availability(db, participant.id)

    supervisor = db.get(Teacher, data.supervisor_id)
    supervisor = require_available_supervisor(supervisor)
    if supervisor.department_id != proposal.department_id:
        raise HTTPException(status_code=409, detail="Supervisor is outside the proposal department")
    if (
        proposal.program_code is not None
        and db.get(TeacherProgram, (supervisor.id, proposal.program_code)) is None
    ):
        raise HTTPException(
            status_code=422, detail="Supervisor does not advise the proposal program"
        )

    planned_load = (
        db.scalar(
            select(func.coalesce(func.sum(Topic.max_students), 0)).where(
                Topic.supervisor_id == supervisor.id,
                Topic.status.in_(
                    (TopicStatus.DRAFT, TopicStatus.CHANGES_REQUESTED, TopicStatus.PUBLISHED)
                ),
            )
        )
        or 0
    ) + proposal.max_students
    current_load = (
        db.scalar(
            select(func.count(Assignment.id)).where(
                Assignment.supervisor_id == supervisor.id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        or 0
    )
    required_limit = max(planned_load, current_load + len(assigned_student_ids))
    if required_limit > supervisor.max_students and not data.increase_supervisor_limit:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "supervisor_planned_load_exceeds_limit",
                "planned_load": required_limit,
                "max_students": supervisor.max_students,
                "confirmation_required": True,
            },
        )
    if data.increase_supervisor_limit and required_limit > supervisor.max_students:
        supervisor.max_students = required_limit
        db.add(
            Notification(
                user_id=supervisor.user_id,
                kind=NotificationKind.SUPERVISOR_LIMIT_CHANGED,
                title="Изменён лимит нагрузки",
                body=f"Лимит повышен до {required_limit} студентов.",
                payload={"max_students": required_limit},
                created_at=now,
                is_read=False,
            )
        )

    topic = Topic(
        period_id=proposal.period_id,
        supervisor_id=supervisor.id,
        department_id=proposal.department_id,
        created_by_user_id=actor.id,
        proposed_by_student_id=proposal.student_id,
        title=proposal.title,
        description=proposal.description,
        max_students=proposal.max_students,
        category=proposal.category,
        program_code=proposal.program_code,
        source=TopicSource.STUDENT,
        status=TopicStatus.PUBLISHED,
        published_at=now,
    )
    db.add(topic)
    db.flush()
    pending_applications = list(
        db.scalars(
            select(Application)
            .where(
                Application.student_id.in_(assigned_student_ids),
                Application.status == ApplicationStatus.PENDING,
            )
            .order_by(Application.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    applications_by_student: dict[int, list[Application]] = {}
    for application in pending_applications:
        applications_by_student.setdefault(application.student_id, []).append(application)
    assignment_comment = "Студенческое предложение темы одобрено заведующим кафедрой"
    for participant in students:
        assignment = new_assignment(
            participant.id, topic, supervisor.id, actor.id, now, assignment_comment
        )
        db.add(assignment)
        withdraw_other_applications(
            applications_by_student.get(participant.id, []),
            actor.id,
            now,
            student_id=participant.id,
        )
        db.add(
            Notification(
                user_id=participant.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                title="Предложенная тема одобрена",
                body=f"Вы закреплены за темой «{proposal.title}».",
                payload={"proposal_id": proposal.id, "topic_id": topic.id},
                created_at=now,
                is_read=False,
            )
        )

    proposal.status = TopicProposalStatus.APPROVED
    proposal.decided_by_user_id = actor.id
    proposal.decided_at = now
    proposal.decision_comment = data.comment
    proposal.topic_id = topic.id
    proposal.history.append(
        TopicProposalHistory(
            action="approved",
            changed_by_user_id=actor.id,
            comment=data.comment,
            topic_id=topic.id,
        )
    )
    db.add(
        Notification(
            user_id=supervisor.user_id,
            kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
            title="Назначена тема от студента",
            body=f"Тема «{proposal.title}» одобрена и опубликована.",
            payload={"proposal_id": proposal.id, "topic_id": topic.id},
            created_at=now,
            is_read=False,
        )
    )
    for invitation in invitations:
        if invitation.status == TopicProposalInvitationStatus.PENDING:
            db.add(
                Notification(
                    user_id=invitation.student.user_id,
                    kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                    title="Тема опубликована — подтвердите участие",
                    body=f"Предложение «{proposal.title}» одобрено. Вы можете принять приглашение, пока в команде есть места.",
                    payload={"proposal_id": proposal.id, "topic_id": topic.id},
                    created_at=now,
                    is_read=False,
                )
            )
    commit_workflow(db)
    return _proposal_response(_load_proposal(db, proposal.id))


def update_topic_proposal(
    db: Session,
    actor: User,
    proposal_id: int,
    data: TopicProposalUpdate,
) -> TopicProposalResponse:
    """Update editable fields of a student's proposal while changes are requested."""
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    reference = _load_proposal(db, proposal_id)
    if reference.student_id != actor.student.id:
        raise HTTPException(status_code=403, detail="Only the proposal author can edit it")
    teacher_ids = (
        [data.preferred_supervisor_id]
        if "preferred_supervisor_id" in data.model_fields_set
        and data.preferred_supervisor_id is not None
        else []
    )
    lock_participants(db, actor, student_ids=[reference.student_id], teacher_ids=teacher_ids)
    proposal = db.scalar(
        select(TopicProposal)
        .where(TopicProposal.id == proposal_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Topic proposal not found")
    if proposal.student_id != actor.student.id:
        raise HTTPException(status_code=403, detail="Only the proposal author can edit it")
    if proposal.status != TopicProposalStatus.CHANGES_REQUESTED:
        raise HTTPException(
            status_code=409,
            detail="Topic proposal can only be edited when changes are requested",
        )
    if "max_students" in data.model_fields_set and data.max_students is not None:
        invitations = list(
            db.scalars(
                select(TopicProposalInvitation)
                .where(TopicProposalInvitation.proposal_id == proposal.id)
                .order_by(TopicProposalInvitation.id)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        )
        accepted_count = sum(
            1 for invite in invitations if invite.status == TopicProposalInvitationStatus.ACCEPTED
        )
        if data.max_students < 1 + accepted_count:
            raise HTTPException(
                status_code=409,
                detail="Topic capacity cannot be less than confirmed team size",
            )
    if (
        "preferred_supervisor_id" in data.model_fields_set
        and data.preferred_supervisor_id is not None
    ):
        _validate_preferred_supervisor(
            db, data.preferred_supervisor_id, proposal.department_id, proposal.program_code
        )
    for field_name in data.model_fields_set:
        setattr(proposal, field_name, getattr(data, field_name))
    commit_workflow(db)
    return _proposal_response(_load_proposal(db, proposal.id))


def resubmit_topic_proposal(
    db: Session,
    actor: User,
    proposal_id: int,
) -> TopicProposalResponse:
    """Resubmit a revised proposal to department review and notify heads and confirmed teammates."""
    if actor.student is None:
        raise HTTPException(status_code=409, detail="Student profile is required")
    reference = _load_proposal(db, proposal_id)
    if reference.student_id != actor.student.id:
        raise HTTPException(status_code=403, detail="Only the proposal author can submit it")
    invited_student_ids = [invite.student_id for invite in reference.invitations]
    teacher_ids = (
        [reference.preferred_supervisor_id]
        if reference.preferred_supervisor_id is not None
        else []
    )
    lock_participants(
        db,
        actor,
        student_ids=[reference.student_id, *invited_student_ids],
        teacher_ids=teacher_ids,
    )
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == reference.period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=404, detail="Academic period not found")
    if period.status != PeriodStatus.OPEN:
        raise HTTPException(status_code=409, detail="Topic proposals are closed for this period")
    proposal = db.scalar(
        select(TopicProposal)
        .where(TopicProposal.id == proposal_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Topic proposal not found")
    if proposal.student_id != actor.student.id:
        raise HTTPException(status_code=403, detail="Only the proposal author can submit it")
    if proposal.status != TopicProposalStatus.CHANGES_REQUESTED:
        raise HTTPException(
            status_code=409,
            detail="Only proposals with requested changes can be resubmitted",
        )
    invitations = list(
        db.scalars(
            select(TopicProposalInvitation)
            .where(TopicProposalInvitation.proposal_id == proposal.id)
            .order_by(TopicProposalInvitation.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    if (
        db.scalar(
            select(Assignment.id).where(
                Assignment.student_id == proposal.student_id,
                Assignment.status == AssignmentStatus.ACTIVE,
            )
        )
        is not None
    ):
        raise HTTPException(status_code=409, detail="Student already has an active assignment")
    accepted_invitations = [
        invite for invite in invitations if invite.status == TopicProposalInvitationStatus.ACCEPTED
    ]
    if proposal.max_students < 1 + len(accepted_invitations):
        raise HTTPException(
            status_code=409,
            detail="Topic capacity cannot be less than confirmed team size",
        )
    now = workflow_now(db)
    proposal.status = TopicProposalStatus.PENDING
    proposal.decided_by_user_id = None
    proposal.decided_at = None
    proposal.history.append(
        TopicProposalHistory(
            action="resubmitted",
            changed_by_user_id=actor.id,
            comment="Предложение отправлено повторно после доработки",
        )
    )
    student_name = _full_name(proposal.student.user)
    head_user_ids = db.scalars(
        select(Teacher.user_id)
        .join(User, User.id == Teacher.user_id)
        .where(
            Teacher.department_id == proposal.department_id,
            User.role == UserRole.ZAVKAF,
            User.is_active.is_(True),
        )
    )
    for user_id in head_user_ids:
        db.add(
            Notification(
                user_id=user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_SUBMITTED,
                title="Повторно отправлено предложение темы",
                body=f"Студент {student_name} доработал и повторно отправил тему «{proposal.title}».",
                payload={"proposal_id": proposal.id},
                created_at=now,
                is_read=False,
            )
        )
    for invite in accepted_invitations:
        db.add(
            Notification(
                user_id=invite.student.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_SUBMITTED,
                title="Обновлена формулировка предложенной темы",
                body=(
                    f"Студент {student_name} обновил формулировку темы «{proposal.title}» "
                    "и повторно отправил её на рассмотрение."
                ),
                payload={"proposal_id": proposal.id},
                created_at=now,
                is_read=False,
            )
        )
    commit_workflow(db)
    return _proposal_response(_load_proposal(db, proposal.id))


def respond_to_topic_proposal_invitation(
    db: Session,
    actor: User,
    invitation_id: int,
    data: TopicProposalInvitationDecision,
) -> TopicProposalInvitationResponse:
    """Record a classmate's response; after approval, acceptance also assigns them."""
    reference = db.execute(
        select(
            TopicProposalInvitation.proposal_id,
            TopicProposalInvitation.student_id,
            TopicProposal.student_id.label("proposer_id"),
            TopicProposal.period_id,
            TopicProposal.status,
            TopicProposal.topic_id,
        )
        .join(TopicProposal, TopicProposal.id == TopicProposalInvitation.proposal_id)
        .where(TopicProposalInvitation.id == invitation_id)
    ).one_or_none()
    if reference is None:
        raise HTTPException(status_code=404, detail="Topic proposal invitation not found")
    if actor.student is None or actor.student.id != reference.student_id:
        raise HTTPException(status_code=404, detail="Topic proposal invitation not found")
    supervisor_id = None
    if reference.topic_id is not None:
        supervisor_id = db.scalar(select(Topic.supervisor_id).where(Topic.id == reference.topic_id))
    lock_participants(
        db,
        actor,
        student_ids=[reference.student_id, reference.proposer_id],
        teacher_ids=[supervisor_id] if supervisor_id is not None else [],
    )
    period = db.scalar(
        select(AcademicPeriod)
        .where(AcademicPeriod.id == reference.period_id)
        .with_for_update(read=True)
        .execution_options(populate_existing=True)
    )
    if period is None:
        raise HTTPException(status_code=409, detail="Proposal period is no longer available")
    proposal = db.scalar(
        select(TopicProposal)
        .where(TopicProposal.id == reference.proposal_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    invitation = db.scalar(
        select(TopicProposalInvitation)
        .where(TopicProposalInvitation.id == invitation_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if proposal is None or invitation is None or invitation.student_id != actor.student.id:
        raise HTTPException(status_code=404, detail="Topic proposal invitation not found")
    if invitation.status != TopicProposalInvitationStatus.PENDING:
        raise HTTPException(status_code=409, detail="Invitation has already been answered")
    if proposal.status == TopicProposalStatus.REJECTED:
        raise HTTPException(status_code=409, detail="The proposal is no longer active")

    now = workflow_now(db)
    if data.accepted and proposal.status == TopicProposalStatus.APPROVED:
        topic = db.scalar(
            select(Topic)
            .where(Topic.id == proposal.topic_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if topic is None or topic.status != TopicStatus.PUBLISHED:
            raise HTTPException(status_code=409, detail="The approved topic is no longer available")
        student = db.get(Student, invitation.student_id)
        check_assignment_student(student, topic)
        check_assignment_availability(db, student.id)
        assigned_count = (
            db.scalar(
                select(func.count(Assignment.id)).where(
                    Assignment.topic_id == topic.id,
                    Assignment.status == AssignmentStatus.ACTIVE,
                )
            )
            or 0
        )
        if assigned_count >= topic.max_students:
            raise HTTPException(
                status_code=409, detail="The approved topic has no available places"
            )
        supervisor = require_available_supervisor(db.get(Teacher, topic.supervisor_id))
        current_load = (
            db.scalar(
                select(func.count(Assignment.id)).where(
                    Assignment.supervisor_id == supervisor.id,
                    Assignment.status == AssignmentStatus.ACTIVE,
                )
            )
            or 0
        )
        if current_load >= supervisor.max_students:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "supervisor_limit_reached",
                    "current_load": current_load,
                    "max_students": supervisor.max_students,
                    "confirmation_required": True,
                },
            )
        pending_applications = list(
            db.scalars(
                select(Application)
                .where(
                    Application.student_id == student.id,
                    Application.status == ApplicationStatus.PENDING,
                )
                .order_by(Application.id)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        )
        assignment = new_assignment(
            student.id,
            topic,
            supervisor.id,
            actor.id,
            now,
            "Студент подтвердил приглашение в команду темы",
        )
        db.add(assignment)
        withdraw_other_applications(pending_applications, actor.id, now, student_id=student.id)
        db.add(
            Notification(
                user_id=student.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                title="Вы присоединились к теме",
                body=f"Вы закреплены за темой «{topic.title}».",
                payload={"proposal_id": proposal.id, "topic_id": topic.id},
                created_at=now,
                is_read=False,
            )
        )
        db.add(
            Notification(
                user_id=supervisor.user_id,
                kind=NotificationKind.TOPIC_PROPOSAL_DECISION,
                title="Студент присоединился к команде",
                body=f"Студент {_full_name(student.user)} подтвердил участие в теме «{topic.title}».",
                payload={"proposal_id": proposal.id, "topic_id": topic.id},
                created_at=now,
                is_read=False,
            )
        )
    invitation.status = (
        TopicProposalInvitationStatus.ACCEPTED
        if data.accepted
        else TopicProposalInvitationStatus.DECLINED
    )
    invitation.responded_at = now
    db.add(
        Notification(
            user_id=proposal.student.user_id,
            kind=NotificationKind.TOPIC_PROPOSAL_RESPONSE,
            title="Ответ на приглашение в команду",
            body=(
                f"Студент {_full_name(actor)} принял приглашение."
                if data.accepted
                else f"Студент {_full_name(actor)} отказался от приглашения."
            ),
            payload={"proposal_id": proposal.id, "invitation_id": invitation.id},
            created_at=now,
            is_read=False,
        )
    )
    commit_workflow(db)
    result = db.scalar(
        select(TopicProposalInvitation)
        .where(TopicProposalInvitation.id == invitation.id)
        .options(
            joinedload(TopicProposalInvitation.proposal)
            .joinedload(TopicProposal.student)
            .joinedload(Student.user),
            joinedload(TopicProposalInvitation.proposal)
            .joinedload(TopicProposal.student)
            .joinedload(Student.group),
        )
    )
    return _invitation_response(result)


def _check_manager_scope(actor: User, department_id: int) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role != UserRole.ZAVKAF or actor.teacher is None:
        raise HTTPException(status_code=403, detail="Department manager role is required")
    if actor.teacher.department_id != department_id:
        raise HTTPException(status_code=403, detail="Proposal is outside your department")
