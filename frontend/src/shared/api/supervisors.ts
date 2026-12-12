import { apiClient } from './client';
import type { SupervisorLoad } from '../mocks/supervisors';

export const fetchSupervisors = async (includeStudents = false): Promise<SupervisorLoad[]> => {
  const endpoint = includeStudents ? '/workload/supervisors?include_students=true' : '/workload/supervisors';
  const workloads = await apiClient<Array<{
    supervisor_id: number;
    full_name: string;
    email: string;
    department_name: string;
    current_load: number;
    max_students: number;
    students: Array<{
      id: number;
      full_name: string;
      group_name: string;
      topic_title: string;
      progress_percent: number;
      current_stage_label: string;
    }>;
  }>>(endpoint);

  return workloads.map((workload) => ({
    id: workload.supervisor_id,
    name: workload.full_name,
    degree: workload.department_name,
    loadCurrent: workload.current_load,
    loadMax: workload.max_students,
    statusText: workload.current_load >= workload.max_students ? 'Заполнен' : 'Доступен',
    statusType: workload.current_load >= workload.max_students ? 'green' : 'yellow',
    students: workload.students.map(student => ({
      id: student.id,
      name: student.full_name,
      group: student.group_name,
      topic: student.topic_title,
      progress: student.progress_percent,
      stage: student.current_stage_label,
    })),
  }));
};
