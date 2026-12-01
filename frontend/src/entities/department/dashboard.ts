import type { Application } from "../application/types";

export interface DepartmentApplication extends Application {
  supervisor_name?: string;
  current_load?: number;
  max_students?: number;
  decision_comment?: string;
}

export interface DepartmentDashboard {
  students_count: number;
  supervisors_count: number;
  active_assignments: number;
  admitted_to_defense?: number;
  active_assignments_change?: number;
  admitted_to_defense_change?: number;
  recent_applications?: DepartmentApplication[];
}
