import type { TopicStatus } from "./types";
export interface SupervisorTopic {
  id: number;
  period_id: number;
  title: string;
  description: string;
  category?: string | null;
  program_code?: string | null;
  status: TopicStatus;
  is_reserved: boolean;
}
export type CreateSupervisorTopic = Pick<
  SupervisorTopic,
  | "period_id"
  | "title"
  | "description"
  | "category"
  | "program_code"
>;
export interface TopicPeriod {
  id: number;
  name: string;
}
