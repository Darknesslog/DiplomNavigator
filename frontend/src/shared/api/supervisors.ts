import { apiClient } from './client';

export interface SupervisorLoadStudent {
  id: number;
  name: string;
  group: string;
  topic: string;
  progress: number;
  stage: string;
}

export interface SupervisorLoad {
  id: number;
  name: string;
  email: string;
  degree: string;
  loadCurrent: number;
  plannedLoad: number;
  loadMax: number;
  availablePlaces: number;
  plannedOverLimit: boolean;
  statusText: string;
  statusType: 'green' | 'yellow';
  students: SupervisorLoadStudent[];
}

export const fetchSupervisors = async (includeStudents = false): Promise<SupervisorLoad[]> => {
  const endpoint = includeStudents
    ? '/workload/supervisors?include_students=true&limit=100'
    : '/workload/supervisors?limit=100';
  const workloads = await apiClient<Array<{
    supervisor_id: number;
    full_name: string;
    email: string;
    department_name: string;
    current_load: number;
    planned_load: number;
    max_students: number;
    available_places: number;
    planned_over_limit: boolean;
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
    email: workload.email,
    degree: workload.department_name,
    loadCurrent: workload.current_load,
    plannedLoad: workload.planned_load,
    loadMax: workload.max_students,
    availablePlaces: workload.available_places,
    plannedOverLimit: workload.planned_over_limit,
    statusText: workload.current_load >= workload.max_students ? 'Заполнен' : 'Доступен',
    statusType: workload.current_load >= workload.max_students ? 'green' : 'yellow',
    students: workload.students.map((student) => ({
      id: student.id,
      name: student.full_name,
      group: student.group_name,
      topic: student.topic_title,
      progress: student.progress_percent,
      stage: student.current_stage_label,
    })),
  }));
};
