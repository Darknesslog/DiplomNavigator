"""Все ORM-модели проекта.

Модуль импортирует каждую модель, чтобы `Base.metadata` содержал полную схему.
Alembic и скрипты генерации SQL/документации работают именно через него.
"""

from __future__ import annotations

from backend.app.models.accounts import Student, Teacher, User
from backend.app.models.attention import AttentionSignal, StudentActivityEvent
from backend.app.models.base import Base, IdMixin, TimestampMixin
from backend.app.models.department_history import DepartmentChangeHistory
from backend.app.models.enums import (
    ApplicationStatus,
    AssignmentStage,
    AssignmentStatus,
    PeriodStatus,
    Semester,
    TopicArchiveReason,
    TopicDeletionRequestStatus,
    TopicProposalInvitationStatus,
    TopicProposalStatus,
    TopicSource,
    TopicStatus,
    UserRole,
)
from backend.app.models.feedback import AssignmentStageFeedback, AssignmentStageFeedbackHistory
from backend.app.models.misc import Attachment, Notification
from backend.app.models.period import AcademicPeriod
from backend.app.models.refs import (
    AcademicProgram,
    Department,
    Faculty,
    StudyGroup,
    TeacherProgram,
    TeacherStudyGroup,
)
from backend.app.models.stages import (
    AssignmentStageProgress,
    AssignmentStageSubmission,
    TopicStage,
    TopicStageHistory,
)
from backend.app.models.topic import Topic, TopicDeletionRequest
from backend.app.models.topic_proposal import (
    TopicProposal,
    TopicProposalHistory,
    TopicProposalInvitation,
)
from backend.app.models.work_comment import WorkComment
from backend.app.models.workflow import (
    Application,
    ApplicationStatusHistory,
    Assignment,
    AssignmentProgressHistory,
)

__all__ = [
    "WorkComment",
    "AcademicPeriod",
    "AcademicProgram",
    "Application",
    "ApplicationStatus",
    "ApplicationStatusHistory",
    "Assignment",
    "AssignmentProgressHistory",
    "AssignmentStageProgress",
    "AssignmentStageSubmission",
    "AssignmentStageFeedback",
    "AssignmentStageFeedbackHistory",
    "AssignmentStage",
    "AssignmentStatus",
    "AttentionSignal",
    "Attachment",
    "Base",
    "Department",
    "DepartmentChangeHistory",
    "Faculty",
    "IdMixin",
    "Notification",
    "PeriodStatus",
    "Semester",
    "Student",
    "StudentActivityEvent",
    "StudyGroup",
    "Teacher",
    "TeacherProgram",
    "TeacherStudyGroup",
    "TimestampMixin",
    "Topic",
    "TopicArchiveReason",
    "TopicDeletionRequest",
    "TopicStage",
    "TopicStageHistory",
    "TopicDeletionRequestStatus",
    "TopicProposal",
    "TopicProposalHistory",
    "TopicProposalInvitation",
    "TopicProposalInvitationStatus",
    "TopicProposalStatus",
    "TopicSource",
    "TopicStatus",
    "User",
    "UserRole",
]
