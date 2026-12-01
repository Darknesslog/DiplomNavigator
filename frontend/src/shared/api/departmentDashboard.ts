import { apiClient } from "./client";
import type { DepartmentDashboard } from "../../entities/department/dashboard";

export function fetchDepartmentDashboard(): Promise<DepartmentDashboard> {
  return apiClient<DepartmentDashboard>("/dashboard/head");
}
