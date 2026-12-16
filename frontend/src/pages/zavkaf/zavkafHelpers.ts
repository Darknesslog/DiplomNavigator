// src/pages/zavkaf/zavkafHelpers.ts
import type {
  BookingRequestResponse,
  BookingRequestStatus,
  DepartmentTopicStatus,
  DepartmentUserResponse,
  TopicProposalResponse,
  TopicProposalStatus,
} from '../../shared/api/department';

export type DepartmentRequestType = 'application' | 'proposal';

export type DepartmentRequestStatus =
  | BookingRequestStatus
  | TopicProposalStatus;

export interface DepartmentRequestHistoryEntry {
  id: string;
  title: string;
  timeLabel: string;
  comment?: string | null;
  active?: boolean;
}

export interface DepartmentRequestItem {
  type: DepartmentRequestType;
  id: number;
  numberCode: string;
  studentId: number;
  studentName: string;
  studentFullName: string;
  studentEmail: string | null;
  group: string;
  programCode: string | null;
  supervisorId: number | null;
  supervisorName: string | null;
  supervisorFullName: string | null;
  topicId: number | null;
  topicTitle: string;
  description: string | null;
  motivation: string | null;
  maxStudents: number | null;
  category: string | null;
  status: DepartmentRequestStatus;
  statusLabel: string;
  createdAt: string;
  submittedDate: string;
  expiresAt: string | null;
  decidedAt: string | null;
  decisionComment: string | null;
  participants: TopicProposalResponse['participants'];
  history: DepartmentRequestHistoryEntry[];
}

export function formatShortName(fullName: string | null | undefined): string {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '';
  const [last, first, middle] = parts;
  const initials = [first, middle]
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(' ');
  return `${last} ${initials}`.trim();
}

export function formatUserFullName(user: Pick<DepartmentUserResponse, 'last_name' | 'first_name' | 'middle_name'>): string {
  return [user.last_name, user.first_name, user.middle_name]
    .filter(Boolean)
    .join(' ');
}

export function formatDateRu(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeRu(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatRelativeDateTimeRu(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const now = new Date();
  const timePart = `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;

  if (isSameCalendarDay(date, now)) {
    return `Сегодня, ${timePart}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameCalendarDay(date, yesterday)) {
    return `Вчера, ${timePart}`;
  }

  const dayAndMonth = date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
  });
  return `${dayAndMonth}, ${timePart}`;
}

export function buildPageTokens(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis-start' | 'ellipsis-end'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 'ellipsis-end', totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [1, 'ellipsis-start', totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'ellipsis-start', currentPage, 'ellipsis-end', totalPages];
}

export function getRequestStatusBadgeClass(
  status: DepartmentRequestStatus,
  prefix: 'zk-status' | 'app-badge' | 'det-badge' | 'dec-badge',
): string {
  switch (status) {
    case 'approved':
      return `${prefix}--approved`;
    case 'pending':
      return `${prefix}--pending`;
    case 'changes_requested':
      return `${prefix}--rework`;
    case 'rejected':
      return `${prefix}--rejected`;
    case 'withdrawn':
    case 'expired':
      return `${prefix}--nodata`;
  }
}

export function getTopicStatusBadgeClass(status: DepartmentTopicStatus): string {
  switch (status) {
    case 'published':
      return 'top-badge--approved';
    case 'draft':
      return 'top-badge--pending';
    case 'changes_requested':
      return 'top-badge--rework';
    case 'rejected':
      return 'top-badge--rejected';
    case 'archived':
      return 'top-badge--nodata';
  }
}

export function getProposalStatusLabel(status: TopicProposalStatus): string {
  switch (status) {
    case 'pending':
      return 'На рассмотрении';
    case 'changes_requested':
      return 'На доработке';
    case 'approved':
      return 'Утверждено';
    case 'rejected':
      return 'Отклонено';
  }
}

export function getProposalHistoryActionLabel(action: string): string {
  switch (action) {
    case 'submitted':
    case 'created':
      return 'Предложение подано студентом';
    case 'resubmitted':
      return 'Предложение повторно отправлено на рассмотрение';
    case 'changes_requested':
      return 'Отправлено на доработку кафедрой';
    case 'approved':
      return 'Предложение утверждено кафедрой';
    case 'rejected':
      return 'Предложение отклонено кафедрой';
    case 'invitation_accepted':
      return 'Участник принял приглашение';
    case 'invitation_declined':
      return 'Участник отклонил приглашение';
    default:
      return action;
  }
}

export function getInvitationStatusLabel(
  status: TopicProposalResponse['participants'][number]['status'],
): string {
  switch (status) {
    case 'accepted':
      return 'Принято';
    case 'declined':
      return 'Отклонено';
    case 'cancelled':
      return 'Отменено';
    case 'pending':
      return 'Ожидает ответа';
  }
}

export function getStageLabelRu(stage: string | null | undefined): string {
  switch (stage) {
    case 'in_progress':
      return 'Выполнение работы';
    case 'under_review':
      return 'На проверке';
    case 'admitted_to_defense':
      return 'Допущена к защите';
    case 'defended':
      return 'Защищена';
    default:
      return stage || '—';
  }
}

export function buildSupervisorNameMap(
  supervisors: DepartmentUserResponse[],
): Map<number, string> {
  const map = new Map<number, string>();
  for (const sup of supervisors) {
    if (sup.supervisor_id !== null) {
      map.set(sup.supervisor_id, formatUserFullName(sup));
    }
  }
  return map;
}

export function mapBookingRequestToItem(
  row: BookingRequestResponse,
  supervisorNames: Map<number, string>,
): DepartmentRequestItem {
  const supervisorFull = supervisorNames.get(row.topic.supervisor_id) ?? null;
  const history: DepartmentRequestHistoryEntry[] = [];

  if (row.decided_at) {
    history.push({
      id: `decided-${row.id}`,
      title: `Решение: ${row.status_label}`,
      timeLabel: formatDateTimeRu(row.decided_at),
      comment: row.decision_comment,
      active: true,
    });
  } else if (row.status === 'pending') {
    history.push({
      id: `pending-${row.id}`,
      title: 'Ожидает решения',
      timeLabel: row.expires_at
        ? `Срок до ${formatDateTimeRu(row.expires_at)}`
        : 'На рассмотрении',
      active: true,
    });
  } else {
    history.push({
      id: `status-${row.id}`,
      title: row.status_label,
      timeLabel: formatDateTimeRu(row.updated_at),
      comment: row.decision_comment,
      active: true,
    });
  }

  history.push({
    id: `created-${row.id}`,
    title: 'Заявка подана студентом',
    timeLabel: formatDateTimeRu(row.created_at),
    active: false,
  });

  return {
    type: 'application',
    id: row.id,
    numberCode: `З-${String(row.id).padStart(4, '0')}`,
    studentId: row.student_id,
    studentName: formatShortName(row.student.full_name),
    studentFullName: row.student.full_name,
    studentEmail: row.student.email,
    group: row.student.group_name,
    programCode: null,
    supervisorId: row.topic.supervisor_id,
    supervisorName: supervisorFull ? formatShortName(supervisorFull) : null,
    supervisorFullName: supervisorFull,
    topicId: row.topic.id,
    topicTitle: row.topic.title,
    description: null,
    motivation: row.motivation ?? row.justification,
    maxStudents: null,
    category: null,
    status: row.status,
    statusLabel: row.status_label,
    createdAt: row.created_at,
    submittedDate: formatDateRu(row.created_at),
    expiresAt: row.expires_at,
    decidedAt: row.decided_at,
    decisionComment: row.decision_comment,
    participants: [],
    history,
  };
}

export function mapTopicProposalToItem(
  row: TopicProposalResponse,
): DepartmentRequestItem {
  const sortedHistory = [...row.history].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const history: DepartmentRequestHistoryEntry[] =
    sortedHistory.length > 0
      ? sortedHistory.map((entry, idx) => ({
          id: `prop-hist-${row.id}-${idx}`,
          title: entry.changed_by_name
            ? `${getProposalHistoryActionLabel(entry.action)} (${entry.changed_by_name})`
            : getProposalHistoryActionLabel(entry.action),
          timeLabel: formatDateTimeRu(entry.created_at),
          comment: entry.comment,
          active: idx === 0,
        }))
      : [
          {
            id: `prop-created-${row.id}`,
            title: 'Предложение подано студентом',
            timeLabel: formatDateTimeRu(row.created_at),
            active: true,
          },
        ];

  return {
    type: 'proposal',
    id: row.id,
    numberCode: `П-${String(row.id).padStart(4, '0')}`,
    studentId: row.student_id,
    studentName: formatShortName(row.student_name),
    studentFullName: row.student_name,
    studentEmail: null,
    group: row.student_group,
    programCode: row.program_code,
    supervisorId: row.preferred_supervisor_id,
    supervisorName: row.preferred_supervisor_name
      ? formatShortName(row.preferred_supervisor_name)
      : null,
    supervisorFullName: row.preferred_supervisor_name,
    topicId: row.topic_id,
    topicTitle: row.title,
    description: row.description,
    motivation: row.student_motivation,
    maxStudents: row.max_students,
    category: row.category,
    status: row.status,
    statusLabel: getProposalStatusLabel(row.status),
    createdAt: row.created_at,
    submittedDate: formatDateRu(row.created_at),
    expiresAt: null,
    decidedAt: row.decided_at,
    decisionComment: row.decision_comment,
    participants: row.participants,
    history,
  };
}
