from sqlalchemy.engine import make_url

from backend.app.api.stand import fixture_user, rehearsal_enabled
from backend.app.models import User
from backend.scripts.import_mock_fixtures import is_allowed_fixture_database
from backend.scripts.seed import load_json


def test_fixture_import_keeps_mock_and_rehearsal_databases_scoped() -> None:
    assert is_allowed_fixture_database(
        make_url("postgresql://user:pass@localhost:5432/diplom_mock"),
        "development",
    )
    assert is_allowed_fixture_database(
        make_url("postgresql://user:pass@db:5432/dn_candidate"),
        "rehearsal",
    )
    assert not is_allowed_fixture_database(
        make_url("postgresql://user:pass@localhost:5432/dn_candidate"),
        "rehearsal",
    )
    assert not is_allowed_fixture_database(
        make_url("postgresql://user:pass@remote:5432/dn_candidate"),
        "rehearsal",
    )
    assert not is_allowed_fixture_database(
        make_url("sqlite:///dn_candidate.db"),
        "rehearsal",
    )


def test_stand_accepts_synthetic_example_accounts() -> None:
    assert fixture_user(User(email="dmitry_sokolov@example.com"))
    assert fixture_user(User(email="stand.abc123@example.com"))
    assert not fixture_user(User(email="operator@example.org"))


def test_stand_requires_a_key_and_local_rehearsal_database() -> None:
    assert rehearsal_enabled(
        "rehearsal",
        "a sufficiently long operator key",
        "postgresql://user:pass@db:5432/dn_candidate",
    )
    assert not rehearsal_enabled(
        "development",
        "a sufficiently long operator key",
        "postgresql://user:pass@db:5432/dn_candidate",
    )
    assert not rehearsal_enabled(
        "rehearsal",
        "short",
        "postgresql://user:pass@db:5432/dn_candidate",
    )
    assert not rehearsal_enabled(
        "rehearsal",
        "a sufficiently long operator key",
        "postgresql://user:pass@remote:5432/dn_candidate",
    )
    assert not rehearsal_enabled(
        "rehearsal",
        "a sufficiently long operator key",
        "sqlite:///dn_candidate",
    )


def test_seed_topics_have_matching_student_and_supervisor() -> None:
    fixture = load_json("mockdata.json")
    users = {user["id"]: user for user in fixture["users"]}
    students = [user for user in fixture["users"] if user["role"] == "student"]

    published_topics = [
        topic for topic in fixture["topics"] if topic["status"] == "published"
    ]
    assert len({topic["department_id"] for topic in published_topics}) == 2
    for topic in published_topics:
        supervisor = users[topic["supervisor_user_id"]]
        assert supervisor["role"] == "nauchruk"
        assert supervisor["department_id"] == topic["department_id"]
        assert topic["program_code"] in supervisor["program_codes"]
        assert any(
            student["department_id"] == topic["department_id"]
            and student["program_code"] == topic["program_code"]
            for student in students
        )
