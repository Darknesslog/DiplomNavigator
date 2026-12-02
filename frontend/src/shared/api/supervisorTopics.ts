import type {
  CreateSupervisorTopic,
  SupervisorTopic,
  TopicPeriod,
} from "../../entities/topic/supervisorTopics";
import { apiClient } from "./client";
import { toTopicCreateRequest } from "./supervisorContracts";

export async function fetchTopicPeriods(): Promise<TopicPeriod[]> {
  return apiClient<TopicPeriod[]>("/academic-periods");
}

export async function fetchSupervisorTopics(): Promise<SupervisorTopic[]> {
  const limit = 100;
  const topics: SupervisorTopic[] = [];
  for (let offset = 0; ; offset += limit) {
    const page = await apiClient<SupervisorTopic[]>(`/topics?limit=${limit}&offset=${offset}`);
    topics.push(...page);
    if (page.length < limit) return topics;
  }
}

export async function createSupervisorTopic(
  input: CreateSupervisorTopic,
): Promise<SupervisorTopic> {
  return apiClient<SupervisorTopic>("/topics", {
    method: "POST",
    body: JSON.stringify(toTopicCreateRequest(input)),
  });
}
