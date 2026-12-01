import { apiClient } from "./client";
import type { DepartmentApplication } from "../../entities/department/dashboard";

export function fetchDepartmentApplications() {
  return apiClient<DepartmentApplication[]>("/department/applications");
}

export function decideDepartmentApplication(
  id: number,
  decision: "approve" | "reject",
  comment: string,
) {
  return apiClient<DepartmentApplication>(
    `/department/applications/${id}/${decision}`,
    {
      method: "PATCH",
      body: JSON.stringify({ comment }),
    },
  );
}
