// src/shared/api/applications.ts
import { apiClient } from './client';
import type { Application } from '../../entities/application/types';

export interface StudentApplicationResponse extends Application {
  decision_comment: string | null;
  topic: { id: number; title: string };
}

export const fetchApplications = async (): Promise<StudentApplicationResponse[]> => {
  return apiClient<StudentApplicationResponse[]>('/applications/me');
};

export const fetchSupervisorApplications = async (department = false): Promise<Application[]> => {
  const applications = await apiClient<Array<{
    id: number;
    student_id: number;
    topic_id: number;
    status: Application['status'];
    motivation: string | null;
    created_at: string;
    student: { id: number; full_name: string; group_name: string };
    topic: { id: number; title: string };
  }>>(department ? '/booking-requests' : '/supervisor/applications');

  return applications.map((application) => ({
    ...application,
    student_name: application.student.full_name,
    student_group: application.student.group_name,
    topic_title: application.topic.title,
  }));
};

export const decideApplication = (
  applicationId: number,
  approved: boolean,
  comment = '',
  department = false,
) => apiClient(`${department ? '/reservations' : '/supervisor/applications'}/${applicationId}/${approved ? 'approve' : 'reject'}`, {
  method: 'PATCH',
  body: JSON.stringify({ comment: comment || null }),
});
