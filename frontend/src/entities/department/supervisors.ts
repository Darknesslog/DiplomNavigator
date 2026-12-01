export interface DepartmentStudent {
  id: number;
  name: string;
  group: string;
  topic: string;
  progress: number;
  stage: string;
}

export interface DepartmentSupervisor {
  id: number;
  name: string;
  degree: string;
  loadCurrent: number;
  loadMax: number;
  limitMax: number;
  students: DepartmentStudent[];
  topics: { id: number; title: string; students: DepartmentStudent[] }[];
  stages: string[];
}
