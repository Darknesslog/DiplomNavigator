"""Isolated API tests: SQLite for behavior, never the application's configured database."""

from collections.abc import Iterator
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import BigInteger, create_engine, event
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app import config
from backend.app.db import get_db
from backend.app.main import app
from backend.app.models import (
    AcademicPeriod,
    AcademicProgram,
    Application,
    ApplicationStatusHistory,
    Assignment,
    AssignmentProgressHistory,
    AssignmentStageFeedback,
    AssignmentStageFeedbackHistory,
    AssignmentStageProgress,
    AssignmentStageSubmission,
    AttentionSignal,
    Base,
    Department,
    DepartmentChangeHistory,
    Faculty,
    Notification,
    Student,
    StudentActivityEvent,
    StudyGroup,
    Teacher,
    TeacherProgram,
    TeacherStudyGroup,
    Topic,
    TopicDeletionRequest,
    TopicProposal,
    TopicProposalHistory,
    TopicProposalInvitation,
    TopicStage,
    TopicStageHistory,
    TopicStatus,
    User,
    UserRole,
    WorkComment,
)
from backend.app.security import hash_password
from backend.tests.constants import PASSWORD, TEST_SECRET


@compiles(BigInteger, "sqlite")
def sqlite_bigint(_type, _compiler, **_kwargs):
    """Use SQLite's identity-compatible INTEGER only inside this test process."""
    return "INTEGER"


@pytest.fixture(scope="session")
def encoded_password() -> str:
    """Reuse a real password hash across fixtures to avoid needless hashing."""
    return hash_password(PASSWORD)


@pytest.fixture()
def sqlite_sessions(encoded_password: str, monkeypatch) -> Iterator[sessionmaker[Session]]:
    """Build only account-related tables and seed both sides of department boundaries."""
    monkeypatch.setattr(config, "SECRET_KEY", TEST_SECRET)
    monkeypatch.setattr(config, "LOGIN_COOLDOWN_MINUTES", 15)
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    tables = [
        Faculty.__table__,
        User.__table__,
        Department.__table__,
        AcademicProgram.__table__,
        StudyGroup.__table__,
        Student.__table__,
        Teacher.__table__,
        TeacherProgram.__table__,
        TeacherStudyGroup.__table__,
        AcademicPeriod.__table__,
        Topic.__table__,
        Application.__table__,
        ApplicationStatusHistory.__table__,
        Assignment.__table__,
        WorkComment.__table__,
        AssignmentProgressHistory.__table__,
        TopicStage.__table__,
        TopicStageHistory.__table__,
        AssignmentStageProgress.__table__,
        AssignmentStageSubmission.__table__,
        AssignmentStageFeedback.__table__,
        AssignmentStageFeedbackHistory.__table__,
        StudentActivityEvent.__table__,
        AttentionSignal.__table__,
        Notification.__table__,
        TopicDeletionRequest.__table__,
        TopicProposal.__table__,
        TopicProposalInvitation.__table__,
        TopicProposalHistory.__table__,
        DepartmentChangeHistory.__table__,
    ]
    Base.metadata.create_all(engine, tables=tables)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as db:
        db.add_all(
            [
                Faculty(id=1, name="Faculty One", short_name="F1"),
                Faculty(id=2, name="Faculty Two", short_name="F2"),
            ]
        )
        db.flush()
        db.add_all(
            [
                Department(id=1, faculty_id=1, name="Department One", short_name="D1"),
                Department(id=2, faculty_id=1, name="Department Two", short_name="D2"),
                Department(id=3, faculty_id=2, name="Department Three", short_name="D3"),
                StudyGroup(id=1, faculty_id=1, name="G1", enrollment_year=2024),
                StudyGroup(id=2, faculty_id=2, name="G2", enrollment_year=2024),
            ]
        )
        roles = {
            1: UserRole.ADMIN,
            2: UserRole.ZAVKAF,
            3: UserRole.STUDENT,
            4: UserRole.NAUCHRUK,
            5: UserRole.STUDENT,
            6: UserRole.NAUCHRUK,
            7: UserRole.ZAVKAF,
            8: UserRole.STUDENT,
            9: UserRole.STUDENT,
        }
        for user_id, role in roles.items():
            db.add(
                User(
                    id=user_id,
                    email=f"user{user_id}@example.com",
                    first_name="First",
                    last_name="Last",
                    password_hash=encoded_password,
                    role=role,
                    is_active=user_id != 8,
                    failed_login_attempts=0,
                )
            )
        db.flush()
        for profile_id, user_id, dept in [(1, 2, 1), (2, 4, 1), (3, 6, 2), (4, 7, 2)]:
            db.add(
                Teacher(
                    id=profile_id,
                    user_id=user_id,
                    department_id=dept,
                    max_students=5,
                    is_available=True,
                )
            )
        for profile_id, user_id, dept in [(1, 3, 1), (2, 5, 2), (3, 8, 1), (4, 9, None)]:
            db.add(Student(id=profile_id, user_id=user_id, group_id=1, department_id=dept))
        db.add(
            AcademicPeriod(
                id=1,
                name="Autumn 2026",
                academic_year=2026,
                semester="autumn",
                starts_on=date(2026, 9, 1),
                ends_on=date(2027, 1, 31),
                application_opens_at=datetime(2026, 9, 1),
                application_closes_at=datetime(2027, 1, 31),
                status="open",
            )
        )
        db.add_all(
            [
                Topic(
                    id=1,
                    period_id=1,
                    supervisor_id=2,
                    department_id=1,
                    created_by_user_id=4,
                    title="Published topic",
                    description="A published topic description.",
                    status=TopicStatus.PUBLISHED,
                ),
                Topic(
                    id=2,
                    period_id=1,
                    supervisor_id=1,
                    department_id=1,
                    created_by_user_id=6,
                    title="Draft topic",
                    description="A draft topic description.",
                    status=TopicStatus.DRAFT,
                ),
            ]
        )
        db.add(
            Application(
                id=1,
                student_id=1,
                topic_id=1,
                motivation="I am interested in this topic.",
                status="pending",
                expires_at=datetime(2026, 12, 31),
            )
        )
        db.commit()
    yield factory
    engine.dispose()


@pytest.fixture()
def sessions(sqlite_sessions: sessionmaker[Session]) -> sessionmaker[Session]:
    """Default to SQLite; the integration subtree overrides only this fixture."""
    return sqlite_sessions


@pytest.fixture()
def client(sessions: sessionmaker[Session]) -> Iterator[TestClient]:
    """Override only the database dependency, exercising real JWT and role dependencies."""

    def override_db() -> Iterator[Session]:
        with sessions() as db:
            yield db

    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture()
def bearer(client: TestClient):
    """Obtain a real signed bearer token for a seeded active account."""

    def headers(user_id: int) -> dict[str, str]:
        response = client.post(
            "/login",
            data={
                "username": f"user{user_id}@example.com",
                "password": PASSWORD,
            },
        )
        assert response.status_code == 200, response.text
        return {"Authorization": "Bearer " + response.json()["access_token"]}

    return headers
