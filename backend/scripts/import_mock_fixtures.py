"""Load the mock catalog into a dedicated local PostgreSQL database."""

import argparse
import json
import os
from datetime import UTC, date, datetime
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.engine import URL

from backend.app.config import ENVIRONMENT
from backend.app.db import SessionLocal, engine
from backend.app.models import (
    AcademicPeriod,
    AcademicProgram,
    Department,
    Faculty,
    Student,
    StudyGroup,
    Teacher,
    TeacherProgram,
    Topic,
    TopicStatus,
    User,
    UserRole,
)
from backend.app.security import hash_password
from backend.scripts.seed import load_json


def is_allowed_fixture_database(address: URL, environment: str) -> bool:
    """Keep fixture imports local, allowing only the dedicated rehearsal DB in Docker."""
    is_postgres = address.get_backend_name() == "postgresql"
    if not is_postgres:
        return False
    if address.host in ("127.0.0.1", "localhost") and address.database == "diplom_mock":
        return True
    return (
        environment == "rehearsal"
        and address.host == "db"
        and address.database == "dn_candidate"
    )


def main() -> None:
    """Load fixture records atomically. An existing import is preserved."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixture", type=Path)
    fixture_path = parser.parse_args().fixture
    data = json.loads(fixture_path.read_text(encoding="utf-8-sig"))
    import_fixture(data)


def import_fixture(data: dict) -> None:
    """Load synthetic fixture data using a single environment-provided password."""
    address = engine.url
    if not is_allowed_fixture_database(address, ENVIRONMENT):
        raise SystemExit(
            "Use local PostgreSQL diplom_mock or the isolated rehearsal database "
            "dn_candidate on the Docker service host db"
        )
    password = os.getenv("SEED_PASSWORD", "")
    if not 10 <= len(password) <= 128:
        raise SystemExit("Set the shared SEED_PASSWORD for the local mock fixture database")
    period = load_json("academic_period.json")
    now = datetime.now(UTC)
    engine.echo = False

    with SessionLocal.begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(1063984)"))
        existing = dict(db.execute(select(User.email, User.role)).all())
        if existing:
            expected = {entry["email"].lower(): UserRole(entry["role"]) for entry in data["users"]}
            if existing == expected:
                print(f"All {len(existing)} mock accounts are already loaded")
                return
            raise SystemExit("The fixture database already contains a different account set")

        faculty = Faculty(name="Учебный факультет DiplomNavigator", short_name="DN")
        db.add(faculty)
        db.flush()
        departments = {
            entry["id"]: Department(
                faculty_id=faculty.id, name=entry["name"], short_name=entry["id"]
            )
            for entry in data["departments"]
        }
        db.add_all(departments.values())
        db.flush()
        programs = {
            entry["code"]: AcademicProgram(
                code=entry["code"],
                name=entry["name"],
                level=entry["level"],
                area=entry["area"],
                department_id=departments[entry["department_id"]].id,
            )
            for entry in data["programs"]
        }
        db.add_all(programs.values())
        academic_period = AcademicPeriod(
            **{
                **period,
                "starts_on": date.fromisoformat(period["starts_on"]),
                "ends_on": date.fromisoformat(period["ends_on"]),
                "application_opens_at": datetime.fromisoformat(period["application_opens_at"]),
                "application_closes_at": datetime.fromisoformat(period["application_closes_at"]),
            }
        )
        db.add(academic_period)
        db.flush()

        accounts = {
            entry["id"]: User(
                email=entry["email"].lower(),
                first_name=entry["first_name"],
                last_name=entry["last_name"],
                middle_name=entry["middle_name"],
                password_hash=hash_password(password),
                role=UserRole(entry["role"]),
            )
            for entry in data["users"]
        }
        db.add_all(accounts.values())
        db.flush()
        groups: dict[str, StudyGroup] = {}
        supervisors: dict[str, Teacher] = {}
        qualifications: dict[str, set[str]] = {}
        for entry in data["users"]:
            account = accounts[entry["id"]]
            if account.role == UserRole.ADMIN:
                continue
            department = departments[entry["department_id"]]
            if account.role == UserRole.STUDENT:
                code = entry["program_code"]
                name = entry["group_name"]
                if programs[code].department_id != department.id:
                    raise ValueError(f"Program outside student's department: {entry['id']}")
                if name not in groups:
                    group = StudyGroup(
                        name=name,
                        program_code=code,
                        faculty_id=faculty.id,
                        enrollment_year=academic_period.academic_year,
                    )
                    groups[name] = group
                    db.add(group)
                    db.flush()
                group = groups[name]
                if group.program_code != code:
                    raise ValueError(f"Conflicting programs for group {name}")
                db.add(
                    Student(
                        user_id=account.id,
                        department_id=department.id,
                        group_id=group.id,
                        record_book_number=entry["record_book_number"],
                    )
                )
                continue

            teacher = Teacher(
                user_id=account.id,
                department_id=department.id,
                position=entry.get("position"),
                max_students=entry.get("max_students", 0),
                is_available=account.role == UserRole.NAUCHRUK,
            )
            db.add(teacher)
            if account.role == UserRole.NAUCHRUK:
                supervisors[entry["id"]] = teacher
                qualifications[entry["id"]] = set(entry["program_codes"])

        db.flush()
        for key, teacher in supervisors.items():
            for code in qualifications[key]:
                if programs[code].department_id != teacher.department_id:
                    raise ValueError(f"Program outside supervisor's department: {key}")
                db.add(TeacherProgram(teacher_id=teacher.id, program_code=code))

        for entry in data.get("topics", []):
            owner = entry["supervisor_user_id"]
            teacher = supervisors[owner]
            department = departments[entry["department_id"]]
            code = entry["program_code"]
            if code not in qualifications[owner] or department.id != teacher.department_id:
                raise ValueError(f"Invalid program or supervisor on topic {entry['id']}")
            status = TopicStatus(entry["status"])
            db.add(
                Topic(
                    title=entry["title"],
                    description=entry["description"],
                    category=entry["category"],
                    program_code=code,
                    department_id=department.id,
                    supervisor_id=teacher.id,
                    created_by_user_id=teacher.user_id,
                    period_id=academic_period.id,
                    status=status,
                    published_at=now if status == TopicStatus.PUBLISHED else None,
                    archived_at=now if status == TopicStatus.ARCHIVED else None,
                )
            )

    print(
        f"Imported {len(accounts)} accounts, {len(programs)} programs, {len(data.get('topics', []))} topics"
    )


if __name__ == "__main__":
    main()
