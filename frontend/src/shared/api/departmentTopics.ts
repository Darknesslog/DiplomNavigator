import { apiClient } from "./client";
import type {
  DepartmentTopic,
  TopicDirectories,
  CreateDepartmentTopic,
} from "../../entities/department/topics";
// Proposed department contract; backend implementation must match these endpoints.
export const fetchDepartmentTopics = () =>
  apiClient<DepartmentTopic[]>("/department/topics");
export const fetchDepartmentTopicDirectories = () =>
  apiClient<TopicDirectories>("/department/topics/directories");
export const createDepartmentTopic = (input: CreateDepartmentTopic) =>
  apiClient<DepartmentTopic>("/department/topics", {
    method: "POST",
    body: JSON.stringify(input),
  });
export const updateDepartmentTopic = (
  id: number,
  capacity: number,
  studentId: number | null,
) =>
  apiClient<DepartmentTopic>(`/department/topics/${id}/capacity`, {
    method: "PATCH",
    body: JSON.stringify({ capacity, studentId }),
  });
