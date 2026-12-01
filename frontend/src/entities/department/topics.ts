import type { TopicStatus } from "../topic/types";
export interface TopicStudent {
  id: number;
  name: string;
  group: string;
}
export interface DepartmentTopic {
  id: number;
  title: string;
  description: string;
  status?: TopicStatus;
  reviewReason?: string;
  supervisorId: number;
  supervisorName: string;
  direction: string | null;
  capacity: number | null;
  students: TopicStudent[];
}
export interface TopicDirectories {
  supervisors: {
    id: number;
    name: string;
    loadCurrent?: number;
    loadMax?: number;
  }[];
  directions: string[];
  groups: string[];
  students: TopicStudent[];
}
export interface CreateDepartmentTopic {
  title: string;
  description: string;
  knowledge: string;
  skills: string;
  supervisorId: number;
  direction: string;
  group: string | null;
}
