import { apiClient } from "./client";
import { useMocks } from "./mockMode";
import type { DepartmentTopic } from "../../entities/department/topics";
import type { TopicStatus } from "../../entities/topic/types";
export const topicStatusLabels: Record<TopicStatus, string> = { draft: "Черновик", pending_review: "На согласовании", published: "Опубликована", rejected: "На доработке", archived: "В архиве" };
export async function changeTopicLifecycle(id: number, action: "submit" | "approve" | "reject" | "archive", reason?: string) {
  if (!useMocks) throw new Error("Согласование пока доступно только в mock-режиме");
  return apiClient<DepartmentTopic>(`/mock/topics/${id}/lifecycle`, { method: "PATCH", body: JSON.stringify({ action, reason }) });
}
