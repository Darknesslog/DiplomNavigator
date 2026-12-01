import { apiClient } from "./client";
import type { DepartmentSupervisor } from "../../entities/department/supervisors";

export const fetchSupervisors = () =>
  apiClient<DepartmentSupervisor[]>("/department/supervisors");

export const updateSupervisorLimit = (id: number, limit: number) =>
  apiClient<DepartmentSupervisor>(`/department/supervisors/${id}/limit`, {
    method: "PATCH",
    body: JSON.stringify({ limit }),
  });
