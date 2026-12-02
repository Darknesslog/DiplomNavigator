import type { Application, StudentData } from '../../entities/student/student';
import { fetchApplications, type StudentApplicationResponse } from './applications';
import { getMe } from './auth';
import { applyForTopic as submitApplication, fetchTopics } from './topics';
import { fetchMyWork } from './work';

function toApplication(application: StudentApplicationResponse): Application {
  return {
    id: application.id,
    topicId: application.topic_id,
    topicTitle: application.topic.title,
    date: new Date(application.created_at).toLocaleDateString('ru-RU'),
    status: application.status,
    reason: application.decision_comment ?? undefined,
  };
}

export async function fetchStudent(): Promise<StudentData> {
  const [profile, catalog, applications, works] = await Promise.all([
    getMe(),
    fetchTopics(),
    fetchApplications(),
    fetchMyWork(),
  ]);
  const topics = catalog.map(topic => ({
    id: topic.id,
    title: topic.title,
    description: topic.description,
    supervisor: topic.supervisor_name ?? '—',
    available: topic.is_free ?? false,
    category: topic.category ?? '—',
    direction: topic.program_code ?? '—',
  }));
  const work = works.find(item => item.status === 'active')
    ?? works.find(item => item.status === 'completed');
  const workTopic = work?.topic && (topics.find(topic => topic.id === work.topic_id) ?? {
    id: work.topic.id,
    title: work.topic.title,
    supervisor: work.supervisor_name ?? '—',
    description: '',
    available: false,
    category: '—',
    direction: '—',
  });
  return {
    name: [profile.last_name, profile.first_name, profile.middle_name].filter(Boolean).join(' '),
    topics,
    applications: applications.map(toApplication),
    workTopicId: work?.topic_id ?? 0,
    work,
    workTopic,
    stages: [],
    support: { channel: '', contact: '', hours: '' },
    notifications: [],
  };
}

export async function applyForTopic(id: number, data: StudentData): Promise<StudentData> {
  const application = await submitApplication(id);
  return {
    ...data,
    applications: [toApplication(application), ...data.applications],
  };
}
