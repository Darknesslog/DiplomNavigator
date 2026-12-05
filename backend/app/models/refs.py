"""Справочники: факультеты, кафедры, учебные группы."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, SmallInteger, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.models.base import Base, IdMixin, TimestampMixin

if TYPE_CHECKING:
    from backend.app.models.accounts import Student, Teacher
    from backend.app.models.topic import Topic

class Faculty(IdMixin, TimestampMixin, Base):
    """Факультет (институт)."""

    __tablename__ = "faculties"
    __table_args__ = ({"comment": "Факультеты и институты"},)

    name: Mapped[str] = mapped_column(
        String(200), nullable=False, unique=True, comment="Полное название факультета"
    )
    short_name: Mapped[str] = mapped_column(
        String(30), nullable=False, unique=True, comment="Аббревиатура для интерфейса"
    )

    departments: Mapped[list[Department]] = relationship(back_populates="faculty")
    groups: Mapped[list[StudyGroup]] = relationship(back_populates="faculty")

    def __repr__(self) -> str:  # pragma: no cover - только для отладки
        return f"<Faculty {self.short_name}>"


class Department(IdMixin, TimestampMixin, Base):
    """Кафедра — подразделение, к которому относятся научные руководители."""

    __tablename__ = "departments"
    __table_args__ = (
        UniqueConstraint("faculty_id", "name"),
        {"comment": "Кафедры"},
    )

    faculty_id: Mapped[int] = mapped_column(
        ForeignKey("faculties.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
        comment="Факультет, к которому относится кафедра",
    )
    name: Mapped[str] = mapped_column(
        String(200), nullable=False, comment="Полное название кафедры"
    )
    short_name: Mapped[str] = mapped_column(
        String(30), nullable=False, unique=True, comment="Аббревиатура кафедры"
    )

    faculty: Mapped[Faculty] = relationship(back_populates="departments")
    teachers: Mapped[list[Teacher]] = relationship(back_populates="department")
    topics: Mapped[list[Topic]] = relationship(back_populates="department")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Department {self.short_name}>"


class StudyGroup(IdMixin, TimestampMixin, Base):
    """Учебная группа студента."""

    __tablename__ = "study_groups"
    __table_args__ = ({"comment": "Учебные группы"},)

    faculty_id: Mapped[int] = mapped_column(
        ForeignKey("faculties.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
        comment="Факультет группы",
    )
    name: Mapped[str] = mapped_column(
        String(50), nullable=False, unique=True, comment="Название группы, например ИУ7-41Б"
    )
    enrollment_year: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, comment="Год поступления группы"
    )
    program_code: Mapped[str | None] = mapped_column(
        ForeignKey("academic_programs.code", ondelete="RESTRICT"), index=True
    )

    faculty: Mapped[Faculty] = relationship(back_populates="groups")
    students: Mapped[list[Student]] = relationship(back_populates="group")
    supervisor_scopes: Mapped[list[TeacherStudyGroup]] = relationship(
        back_populates="study_group", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:  # pragma: no cover
        return f"<StudyGroup {self.name}>"


class AcademicProgram(Base):
    """Education program used by a cohort and its topic catalog."""

    __tablename__ = "academic_programs"

    code: Mapped[str] = mapped_column(String(8), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    level: Mapped[str] = mapped_column(String(16))
    area: Mapped[str] = mapped_column(String(16))
    department_id: Mapped[int] = mapped_column(
        ForeignKey("departments.id", ondelete="RESTRICT"), index=True
    )


class TeacherProgram(Base):
    """Program a supervisor is qualified to advise."""

    __tablename__ = "teacher_programs"

    teacher_id: Mapped[int] = mapped_column(
        ForeignKey("teachers.id", ondelete="CASCADE"), primary_key=True
    )
    program_code: Mapped[str] = mapped_column(
        ForeignKey("academic_programs.code", ondelete="RESTRICT"), primary_key=True
    )


class TeacherStudyGroup(Base):
    """Optional group scope for supervisor notifications; no rows means department-wide."""

    __tablename__ = "teacher_study_groups"

    teacher_id: Mapped[int] = mapped_column(
        ForeignKey("teachers.id", ondelete="CASCADE"), primary_key=True
    )
    study_group_id: Mapped[int] = mapped_column(
        ForeignKey("study_groups.id", ondelete="CASCADE"), primary_key=True
    )

    teacher: Mapped[Teacher] = relationship(back_populates="group_scopes")
    study_group: Mapped[StudyGroup] = relationship(back_populates="supervisor_scopes")
