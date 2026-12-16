// src/shared/api/department.ts
import { apiClient } from './client';

export interface HeadTopicCounts {
  draft: number;
  published: number;
  changes_requested: number;
  rejected: number;
  archived: number;
}

export interface HeadDashboardResponse {
  department_id: number;
  department_name: string;
  students_count: number;
  supervisors_count: number;
  active_assignments: number;
  pending_applications: number;
  topics: HeadTopicCounts;
  current_load: number;
  planned_load: number;
  max_students: number;
  available_places: number;
}

export interface AttentionSignalResponse {
  id: number;
  student_id: number;
  student_name: string;
  assignment_id: number;
  topic_title: string;
  stage_progress_id: number;
  stage_title: string;
  due_at: string;
  kind: string;
  reason: string;
  triggered_at: string;
  status: string;
  resolved_at: string | null;
  resolved_by_user_id: number | null;
  resolution_comment: string | null;
}

export type BookingRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'withdrawn'
  | 'expired';

export interface StudentSummaryResponse {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  email: string;
  group_id: number;
  group_name: string;
  department_id: number | null;
  record_book_number: string | null;
  admission_year: number | null;
  full_name: string;
}

export interface TopicSummaryResponse {
  id: number;
  title: string;
  department_id: number | null;
  supervisor_id: number;
}

export interface BookingRequestResponse {
  id: number;
  student_id: number;
  topic_id: number;
  status: BookingRequestStatus;
  motivation: string | null;
  justification: string | null;
  expires_at: string | null;
  cooldown_until: string | null;
  decided_by_user_id: number | null;
  decided_at: string | null;
  decision_comment: string | null;
  created_at: string;
  updated_at: string;
  group_name: string;
  status_label: string;
  student: StudentSummaryResponse;
  topic: TopicSummaryResponse;
}

export type TopicProposalStatus =
  | 'pending'
  | 'changes_requested'
  | 'approved'
  | 'rejected';

export type TopicProposalInvitationStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'cancelled';

export interface TopicProposalParticipantResponse {
  student_id: number;
  full_name: string;
  group_name: string;
  status: TopicProposalInvitationStatus;
  responded_at: string | null;
}

export interface TopicProposalHistoryResponse {
  action: string;
  changed_by_name: string | null;
  comment: string | null;
  created_at: string;
}

export interface TopicProposalResponse {
  id: number;
  student_id: number;
  student_name: string;
  student_group: string;
  period_id: number;
  program_code: string | null;
  preferred_supervisor_id: number | null;
  preferred_supervisor_name: string | null;
  title: string;
  description: string;
  category: string | null;
  student_motivation: string | null;
  max_students: number;
  status: TopicProposalStatus;
  created_at: string;
  decided_at: string | null;
  decision_comment: string | null;
  topic_id: number | null;
  participants: TopicProposalParticipantResponse[];
  history: TopicProposalHistoryResponse[];
}

export interface TopicProposalSupervisorOption {
  supervisor_id: number;
  full_name: string;
  academic_degree: string | null;
  position: string | null;
}

export interface TopicProposalDecisionPayload {
  decision: 'approved' | 'changes_requested' | 'rejected';
  supervisor_id?: number | null;
  comment?: string | null;
  increase_supervisor_limit?: boolean;
}

export interface ApplicationDecisionPayload {
  comment?: string | null;
  increase_supervisor_limit?: boolean;
}

export interface DepartmentUserResponse {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  role: 'student' | 'nauchruk' | 'zavkaf' | 'admin';
  is_active: boolean;
  department_id: number | null;
  last_login_at: string | null;
  department_name: string | null;
  group_id: number | null;
  group_name: string | null;
  record_book_number: string | null;
  admission_year: number | null;
  student_id: number | null;
  supervisor_id: number | null;
}

export interface SupervisorWorkloadResponse {
  supervisor_id: number;
  user_id: number;
  full_name: string;
  email: string;
  department_id: number;
  department_name: string;
  current_load: number;
  planned_load: number;
  max_students: number;
  available_places: number;
  planned_over_limit: boolean;
}

export interface LimitUpdateResponse {
  supervisor: SupervisorWorkloadResponse;
  department_workload: SupervisorWorkloadResponse[];
}

export type AssignmentStatus = 'active' | 'completed' | 'cancelled';

export type AssignmentStage =
  | 'in_progress'
  | 'under_review'
  | 'admitted_to_defense'
  | 'defended';

export interface AssignmentResponse {
  id: number;
  student_id: number;
  topic_id: number;
  supervisor_id: number;
  status: AssignmentStatus;
  progress_percent: number;
  current_stage: AssignmentStage;
  assigned_at: string;
  created_at: string;
  updated_at: string;
  student: StudentSummaryResponse;
  topic: TopicSummaryResponse;
  stage_count: number;
  completed_stage_count: number;
  readiness_percent: number | null;
  group_name: string;
  status_label: string;
  current_stage_label: string;
}

export interface ProgressHistoryEntry {
  changed_at: string;
  changed_by_user_id: number | null;
  from_stage: AssignmentStage | null;
  from_progress_percent: number | null;
  current_stage: AssignmentStage;
  progress_percent: number;
  comment: string | null;
}

export interface ManualAssignmentPayload {
  student_id: number;
  topic_id: number;
  comment: string;
  increase_supervisor_limit?: boolean;
}

export type DepartmentTopicStatus =
  | 'draft'
  | 'published'
  | 'changes_requested'
  | 'rejected'
  | 'archived';

export type DepartmentTopicSource = 'teacher' | 'student' | 'company';

export type DepartmentTopicArchiveReason = 'deleted' | 'completed' | 'expired';

export interface DepartmentTopicResponse {
  id: number;
  period_id: number;
  supervisor_id: number;
  department_id: number | null;
  created_by_user_id: number;
  proposed_by_student_id: number | null;
  title: string;
  description: string;
  max_students: number;
  category: string | null;
  program_code: string | null;
  status: DepartmentTopicStatus;
  source: DepartmentTopicSource;
  company_name: string | null;
  published_at: string | null;
  archived_at: string | null;
  archive_reason: DepartmentTopicArchiveReason | null;
  last_moderation_comment: string | null;
  created_at: string;
  updated_at: string;
  is_reserved: boolean;
  active_assignment_count: number;
  available_places: number;
  planned_supervisor_load: number;
  supervisor_max_students: number;
  planned_load_exceeds_limit: boolean;
  status_label: string;
  source_label: string;
}

export interface DepartmentTopicCreatePayload {
  period_id: number;
  supervisor_id: number;
  title: string;
  description: string;
  category?: string | null;
  program_code?: string | null;
  source: 'teacher' | 'company';
  company_name?: string | null;
  max_students: number;
  increase_supervisor_limit?: boolean;
}

export interface TopicStatusUpdatePayload {
  status: 'published' | 'changes_requested' | 'rejected' | 'archived';
  comment?: string | null;
}

export interface TopicCapacityUpdatePayload {
  max_students: number;
  increase_supervisor_limit?: boolean;
}

export type TopicDeletionRequestStatus = 'pending' | 'approved' | 'rejected';

export interface TopicDeletionRequestResponse {
  id: number;
  topic_id: number;
  requested_by_user_id: number;
  status: TopicDeletionRequestStatus;
  reason: string | null;
  decided_by_user_id: number | null;
  decided_at: string | null;
  decision_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicPeriodResponse {
  id: number;
  name: string;
  academic_year: number;
}

export const fetchHeadDashboard = (): Promise<HeadDashboardResponse> =>
  apiClient<HeadDashboardResponse>('/dashboard/head');

export const fetchDepartmentAttention = (
  includeResolved = false,
): Promise<AttentionSignalResponse[]> =>
  apiClient<AttentionSignalResponse[]>(
    `/department/attention?include_resolved=${includeResolved ? 'true' : 'false'}`,
  );

export const reconcileDepartmentAttention = (): Promise<AttentionSignalResponse[]> =>
  apiClient<AttentionSignalResponse[]>('/department/attention/reconcile', {
    method: 'POST',
  });

export const resolveDepartmentAttention = (
  signalId: number,
  comment: string,
): Promise<AttentionSignalResponse> =>
  apiClient<AttentionSignalResponse>(`/department/attention/${signalId}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ comment }),
  });

export const fetchDepartmentBookingRequests = (
  status?: BookingRequestStatus,
): Promise<BookingRequestResponse[]> => {
  const params = new URLSearchParams({ limit: '100' });
  if (status) params.set('status', status);
  return apiClient<BookingRequestResponse[]>(`/booking-requests?${params.toString()}`);
};

export const approveDepartmentReservation = (
  applicationId: number,
  payload: ApplicationDecisionPayload = {},
): Promise<BookingRequestResponse> =>
  apiClient<BookingRequestResponse>(`/reservations/${applicationId}/approve`, {
    method: 'PATCH',
    body: JSON.stringify({
      comment: payload.comment || null,
      increase_supervisor_limit: Boolean(payload.increase_supervisor_limit),
    }),
  });

export const rejectDepartmentReservation = (
  applicationId: number,
  payload: { comment?: string | null } = {},
): Promise<BookingRequestResponse> =>
  apiClient<BookingRequestResponse>(`/reservations/${applicationId}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({
      comment: payload.comment || null,
      increase_supervisor_limit: false,
    }),
  });

export const fetchDepartmentTopicProposals = (
  status?: TopicProposalStatus,
): Promise<TopicProposalResponse[]> => {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiClient<TopicProposalResponse[]>(`/topic-proposals${query}`);
};

export const fetchTopicProposalSupervisors = (
  proposalId: number,
): Promise<TopicProposalSupervisorOption[]> =>
  apiClient<TopicProposalSupervisorOption[]>(`/topic-proposals/${proposalId}/supervisors`);

export const decideDepartmentTopicProposal = (
  proposalId: number,
  payload: TopicProposalDecisionPayload,
): Promise<TopicProposalResponse> => {
  const isApprove = payload.decision === 'approved';
  return apiClient<TopicProposalResponse>(
    `/topic-proposals/${proposalId}/decision`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        decision: payload.decision,
        supervisor_id: isApprove ? payload.supervisor_id ?? null : null,
        comment: payload.comment || null,
        increase_supervisor_limit: isApprove
          ? Boolean(payload.increase_supervisor_limit)
          : false,
      }),
    },
  );
};

export const fetchDepartmentStudents = (): Promise<DepartmentUserResponse[]> =>
  apiClient<DepartmentUserResponse[]>('/students?limit=100');

export const fetchDepartmentSupervisorsDirectory = (): Promise<DepartmentUserResponse[]> =>
  apiClient<DepartmentUserResponse[]>('/supervisors?limit=100');

export const updateSupervisorLimit = (
  supervisorId: number,
  maxStudents: number,
): Promise<LimitUpdateResponse> =>
  apiClient<LimitUpdateResponse>(`/supervisors/${supervisorId}/limit`, {
    method: 'PATCH',
    body: JSON.stringify({ max_students: maxStudents }),
  });

export const createManualAssignment = (
  payload: ManualAssignmentPayload,
): Promise<AssignmentResponse> =>
  apiClient<AssignmentResponse>('/assignments', {
    method: 'POST',
    body: JSON.stringify({
      student_id: payload.student_id,
      topic_id: payload.topic_id,
      comment: payload.comment,
      increase_supervisor_limit: Boolean(payload.increase_supervisor_limit),
    }),
  });

export const cancelAssignment = (
  assignmentId: number,
  comment: string,
): Promise<AssignmentResponse> =>
  apiClient<AssignmentResponse>(`/assignments/${assignmentId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ comment }),
  });

export const revokeAssignmentAdmission = (
  assignmentId: number,
  comment: string,
): Promise<AssignmentResponse> =>
  apiClient<AssignmentResponse>(`/assignments/${assignmentId}/revoke-admission`, {
    method: 'POST',
    body: JSON.stringify({ comment }),
  });

export const fetchAssignmentProgressHistory = (
  assignmentId: number,
): Promise<ProgressHistoryEntry[]> =>
  apiClient<ProgressHistoryEntry[]>(`/assignments/${assignmentId}/progress-history`);

export const fetchDepartmentTopics = (): Promise<DepartmentTopicResponse[]> =>
  apiClient<DepartmentTopicResponse[]>('/topics?limit=100');

export const fetchAcademicPeriods = (): Promise<AcademicPeriodResponse[]> =>
  apiClient<AcademicPeriodResponse[]>('/academic-periods?limit=50');

export const createDepartmentTopic = (
  payload: DepartmentTopicCreatePayload,
): Promise<DepartmentTopicResponse> =>
  apiClient<DepartmentTopicResponse>('/topics', {
    method: 'POST',
    body: JSON.stringify({
      period_id: payload.period_id,
      supervisor_id: payload.supervisor_id,
      title: payload.title,
      description: payload.description,
      category: payload.category || null,
      program_code: payload.program_code || null,
      source: payload.source,
      company_name: payload.source === 'company' ? payload.company_name || null : null,
      max_students: payload.max_students,
      increase_supervisor_limit: Boolean(payload.increase_supervisor_limit),
    }),
  });

export const moderateDepartmentTopic = (
  topicId: number,
  payload: TopicStatusUpdatePayload,
): Promise<DepartmentTopicResponse> =>
  apiClient<DepartmentTopicResponse>(`/topics/${topicId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      status: payload.status,
      comment: payload.comment || null,
    }),
  });

export const updateDepartmentTopicCapacity = (
  topicId: number,
  payload: TopicCapacityUpdatePayload,
): Promise<DepartmentTopicResponse> =>
  apiClient<DepartmentTopicResponse>(`/topics/${topicId}/capacity`, {
    method: 'PATCH',
    body: JSON.stringify({
      max_students: payload.max_students,
      increase_supervisor_limit: Boolean(payload.increase_supervisor_limit),
    }),
  });

export const fetchTopicDeletionRequests = (): Promise<TopicDeletionRequestResponse[]> =>
  apiClient<TopicDeletionRequestResponse[]>('/topics/deletion-requests?limit=100');

export const approveTopicDeletionRequest = (
  requestId: number,
  comment?: string | null,
): Promise<TopicDeletionRequestResponse> =>
  apiClient<TopicDeletionRequestResponse>(
    `/topics/deletion-requests/${requestId}/approve`,
    {
      method: 'PATCH',
      body: JSON.stringify({ comment: comment || null }),
    },
  );

export const rejectTopicDeletionRequest = (
  requestId: number,
  comment?: string | null,
): Promise<TopicDeletionRequestResponse> =>
  apiClient<TopicDeletionRequestResponse>(
    `/topics/deletion-requests/${requestId}/reject`,
    {
      method: 'PATCH',
      body: JSON.stringify({ comment: comment || null }),
    },
  );
