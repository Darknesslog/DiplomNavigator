// src/entities/work/types.ts
export type AssignmentStage = 'in_progress' | 'under_review' | 'admitted_to_defense' | 'defended';

export interface Work {
  id: number;
  student_id: number;
  topic_id: number;
  status: 'active' | 'completed' | 'cancelled';
  progress_percent: number;
  readiness_percent?: number | null;
  current_stage: AssignmentStage;
  current_stage_label?: string;
  progress_history?: {
    changed_at: string;
    current_stage: AssignmentStage;
    progress_percent: number;
    comment: string | null;
  }[];
  // Для UI
  title?: string;
  supervisor_name?: string;
  topic?: { id: number; title: string; supervisor_id: number };
  student?: { id: number; full_name: string; group_name: string };
}
