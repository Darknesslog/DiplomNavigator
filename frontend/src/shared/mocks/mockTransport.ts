import type { SupervisorTopic, CreateSupervisorTopic } from "../../entities/topic/supervisorTopics";
import { MOCK_STORAGE_KEY, MOCK_SUPERVISOR_TOPICS_KEY, readMockState, writeMockState } from "./mockStorage";
import type {
  CreateDepartmentTopic,
  DepartmentTopic,
} from "../../entities/department/topics";
import { categories, directions, periods, MOCK_SUPERVISOR_TOPICS } from "./supervisorTopics";
import { MOCK_APPLICATIONS } from "./applications";
import { MOCK_TOPICS } from "./topics";
import { studentMock } from "./student";
import type { StudentData } from "../../entities/student/student";
import { MOCK_SUPERVISORS } from "./supervisors";
import { MOCK_SUPERVISOR_DASHBOARD } from "./supervisorDashboard";
import { mockProfile } from "./mockAuth";
import type { AssignmentProgressRequest } from "../api/supervisorContracts";

const applications = structuredClone(MOCK_APPLICATIONS);
const topics = structuredClone(MOCK_TOPICS);
const supervisors = structuredClone(MOCK_SUPERVISORS);
const dashboard = structuredClone(MOCK_SUPERVISOR_DASHBOARD);

// Keep the existing supervisor dashboard fixtures as the source for its roster.
const dashboardSupervisor = supervisors.find((item) => item.id === 2)!;
dashboardSupervisor.students = dashboard.students.map((student) => ({
  id: student.id,
  name: student.name,
  group: student.group,
  topic: student.topic,
  progress: student.progress,
  stage: student.stage,
}));
for (const topic of MOCK_SUPERVISOR_TOPICS) {
  topics.push({
    id: topic.id,
    title: topic.title,
    description: topic.description,
    status: topic.status,
    department_id: 1,
    supervisor_id: dashboardSupervisor.id,
    company_name: null,
    is_free: false,
  });
}
const firstSupervisor = supervisors[0];
for (const student of firstSupervisor.students) {
  topics.push({
    id: Math.max(...topics.map((topic) => topic.id)) + 1,
    title: student.topic,
    description: "",
    status: "published",
    department_id: 1,
    supervisor_id: firstSupervisor.id,
    company_name: null,
    is_free: false,
  });
}
for (const topic of topics) {
  const owner = supervisors.find((item) => item.id === topic.supervisor_id);
  topic.supervisor_name = owner?.name;
  topic.supervisor_degree = owner?.degree;
}
function refreshLoads() {
  for (const supervisor of supervisors) {
    supervisor.loadCurrent = supervisor.students.length;
    const full = supervisor.loadCurrent >= supervisor.loadMax;
    supervisor.statusText = full ? "Заполнен" : "Доступен";
    supervisor.statusType = full ? "green" : "yellow";
  }
}


const topicMetadata = new Map<
  number,
  {
    capacity: number;
    supervisorDetails?: Pick<SupervisorTopic, "period_id" | "requirements" | "category" | "fileNames">;
    direction: string | null;
    knowledge?: string;
    skills?: string;
    group?: string | null;
  }
>();
type MockSnapshot = {
  applications: typeof applications;
  topics: typeof topics;
  supervisors: typeof supervisors;
  dashboard: typeof dashboard;
  topicMetadata: [number, typeof topicMetadata extends Map<number, infer V> ? V : never][];
};
function isSnapshot(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const state = value as MockSnapshot;
  return Array.isArray(state.applications) && Array.isArray(state.topics) &&
    Array.isArray(state.supervisors) && state.supervisors.every((item) => item && Array.isArray(item.students)) &&
    state.supervisors.some((item) => item.id === dashboardSupervisor.id) &&
    Array.isArray(state.dashboard?.students) && Array.isArray(state.dashboard?.stages) &&
    Array.isArray(state.topicMetadata) && state.topicMetadata.every((entry) => Array.isArray(entry) && entry.length === 2);
}
const saved = readMockState<MockSnapshot | null>(MOCK_STORAGE_KEY, null, isSnapshot);
if (saved) {
  applications.splice(0, applications.length, ...saved.applications);
  topics.splice(0, topics.length, ...saved.topics);
  // Preserve the reference used by the supervisor dashboard.
  Object.assign(dashboardSupervisor, saved.supervisors.find((item) => item.id === dashboardSupervisor.id));
  supervisors.splice(0, supervisors.length, ...saved.supervisors.map((item) => item.id === dashboardSupervisor.id ? dashboardSupervisor : item));
  Object.assign(dashboard, saved.dashboard);
  for (const [id, metadata] of saved.topicMetadata) topicMetadata.set(id, metadata);
}
function persistMockState() {
  writeMockState<MockSnapshot>(MOCK_STORAGE_KEY, { applications, topics, supervisors, dashboard, topicMetadata: [...topicMetadata] });
}

// Migrate the former separate supervisor catalogue once, preserving existing IDs.
const legacyTopics = readMockState<SupervisorTopic[]>(MOCK_SUPERVISOR_TOPICS_KEY, [], Array.isArray);
for (const item of [...MOCK_SUPERVISOR_TOPICS, ...legacyTopics]) {
  const existing = topics.find((t) => t.supervisor_id === dashboardSupervisor.id && t.title === item.title);
  const id = existing?.id ?? Math.max(0, ...topics.map((t) => t.id)) + 1;
  if (!existing) topics.push({ id, title: item.title, description: item.description, status: item.status, department_id: 1, supervisor_id: dashboardSupervisor.id, company_name: null });
  if (topicMetadata.get(id)?.supervisorDetails) continue;
  topicMetadata.set(id, { capacity: 1, ...topicMetadata.get(id), direction: item.direction, supervisorDetails: { period_id: item.period_id, requirements: item.requirements, category: item.category, fileNames: item.fileNames } });
}
if (legacyTopics.length) {
  persistMockState();
  // Keep the legacy snapshot as a backup; migration is idempotent by owner and title.
}
function supervisorTopics(ownerId: number | null): SupervisorTopic[] {
  return topics.filter(t => t.supervisor_id === ownerId).map(t => {
    const meta = topicMetadata.get(t.id);
    return { id: t.id, title: t.title, description: t.description, status: t.status, reviewReason: t.reviewReason,
      period_id: meta?.supervisorDetails?.period_id ?? periods[0].id,
      requirements: meta?.supervisorDetails?.requirements ?? meta?.knowledge ?? "",
      category: meta?.supervisorDetails?.category ?? "Не указана",
      direction: meta?.direction ?? "Не указано",
      fileNames: meta?.supervisorDetails?.fileNames ?? [],
      studentIds: supervisors.find(s => s.id === ownerId)?.students.filter(s => s.topic === t.title).map(s => s.id) ?? [] };
  });
}

function departmentTopics(): DepartmentTopic[] {
  return topics.map((t) => {
    const supervisor = supervisors.find((s) => s.id === t.supervisor_id);
    const meta = topicMetadata.get(t.id);
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status, reviewReason: t.reviewReason,
      supervisorId: t.supervisor_id,
      supervisorName: supervisor?.name ?? "",
      direction: meta?.direction ?? null,
      capacity: meta?.capacity ?? null,
      students: supervisor?.students.filter((s) => s.topic === t.title) ?? [],
    };
  });
}
function topicDirectories() {
  const assigned = new Set(
    supervisors.flatMap((s) => s.students.map((x) => x.id)),
  );
  const students = [
    ...new Map(
      applications
        .filter(
          (a) =>
            a.student_name && a.student_group && !assigned.has(a.student_id),
        )
        .map((a) => [
          a.student_id,
          { id: a.student_id, name: a.student_name!, group: a.student_group! },
        ]),
    ).values(),
  ];
  return {
    supervisors: supervisors.map(({ id, name, loadCurrent, loadMax }) => ({
      id,
      name,
      loadCurrent,
      loadMax,
    })),
    directions,
    groups: [
      ...new Set(
        applications.flatMap((a) => (a.student_group ? [a.student_group] : [])),
      ),
    ],
    students,
  };
}
function departmentApplications() {
  return applications.map((item) => {
    const topic = topics.find((entry) => entry.id === item.topic_id);
    const supervisor = supervisors.find(
      (entry) => entry.id === topic?.supervisor_id,
    );
    return {
      ...item,
      supervisor_name: topic?.supervisor_name,
      current_load: supervisor?.loadCurrent,
      max_students: supervisor?.loadMax,
    };
  });
}

function departmentSupervisors() {
  return supervisors.map((supervisor) => ({
    ...supervisor,
    limitMax: Math.max(20, supervisor.loadMax),
    stages: dashboard.stages.map((stage) => stage.label),
    topics: topics
      .filter((topic) => topic.supervisor_id === supervisor.id)
      .map((topic) => ({
        id: topic.id,
        title: topic.title,
        students: supervisor.students.filter(
          (student) => student.topic === topic.title,
        ),
      })),
  }));
}

function assignStudent(topicId: number, student: { id: number; name: string; group: string }, capacityOverride?: number) {
  const topic = departmentTopics().find((entry) => entry.id === topicId);
  const supervisor = supervisors.find((entry) => entry.id === topic?.supervisorId);
  if (topic?.status !== "published") throw new Error("Тема не опубликована");
  if (!topic || !supervisor) throw new Error("Тема или руководитель не найдены");
  if (supervisors.some((entry) => entry.students.some((item) => item.id === student.id)))
    throw new Error("Студент уже закреплён");
  if (supervisor.loadCurrent >= supervisor.loadMax) throw new Error("У руководителя нет свободных мест");
  if (topic.students.length >= (capacityOverride ?? topic.capacity ?? 1))
    throw new Error("На теме нет свободных мест");
  const stage = dashboard.stages[0].label;
  supervisor.students.push({ ...student, topic: topic.title, progress: 0, stage });
  if (supervisor.id === dashboardSupervisor.id) {
    dashboard.students.push({ ...student, assignmentId: Math.max(0, ...dashboard.students.map((item) => item.assignmentId)) + 1,
      topicId, topic: topic.title, progress: 0, stage, status: "in_progress", defenseDate: null, history: [] });
  }
  refreshLoads();
}

function approveApplication(item: (typeof applications)[number]) {
  if (!item.student_name || !item.student_group) throw new Error("Данные студента отсутствуют");
  assignStudent(item.topic_id, { id: item.student_id, name: item.student_name, group: item.student_group });
  item.status = "approved";
  for (const other of applications) {
    if (other.id !== item.id && other.student_id === item.student_id && other.status === "pending") other.status = "expired";
  }
}

function studentData(): StudentData {
  const profile = mockProfile();
  const id = profile.student_id;
  if (id === null) throw new Error("Недостаточно прав");
  const assigned = supervisors.flatMap((owner) => owner.students.map((student) => ({ owner, student }))).find((entry) => entry.student.id === id);
  const workTopic = topics.find((topic) => topic.supervisor_id === assigned?.owner.id && topic.title === assigned?.student.topic);
  return {
    ...structuredClone(studentMock),
    name: `${profile.first_name} ${profile.last_name}`,
    topics: departmentTopics().filter((topic) => topics.some((item) => item.id === topic.id && item.status === "published") || topic.id === workTopic?.id).map((topic) => ({
      id: topic.id, title: topic.title, description: topic.description, supervisor: topic.supervisorName,
      category: topicMetadata.get(topic.id)?.supervisorDetails?.category ?? "Не указана", direction: topic.direction ?? MOCK_SUPERVISOR_TOPICS.find((item) => item.id === topic.id)?.direction ?? "Не указано", available: !assigned && topic.students.length < (topic.capacity ?? 1) && supervisors.some((owner) => owner.id === topic.supervisorId && owner.loadCurrent < owner.loadMax),
    })),
    applications: applications.filter((item) => item.student_id === id).map((item) => ({ id: item.id, topicId: item.topic_id, date: new Date(item.created_at).toLocaleDateString("ru-RU"), status: item.status === "withdrawn" ? "expired" : item.status, reason: (item as typeof item & { decision_comment?: string }).decision_comment })),
    workTopicId: workTopic?.id ?? 0,
    stages: assigned ? studentMock.stages.map((stage, index) => ({ ...stage, status: index < 2 ? "done" : index === 2 ? "current" : "waiting", files: [] })) : [],
  };
}

function handleMockRequest(endpoint: string, options: RequestInit): unknown {
  refreshLoads();
  const profile = mockProfile();
  const method = options.method ?? "GET";
  if (method === "GET") {
    switch (endpoint) {
      case "/mock/supervisor/topics":
        return structuredClone(supervisorTopics(profile.supervisor_id));
      case "/department/topics":
        return structuredClone(departmentTopics());
      case "/department/topics/directories":
        return structuredClone(topicDirectories());
      case "/topics":
        return structuredClone(
          topics.filter(topic => profile.role !== "student" || topic.status === "published").map((topic) => ({ ...topic, is_reserved: !departmentTopics().some(t => t.id === topic.id && t.students.length < (t.capacity ?? 1) && supervisors.some(s => s.id === t.supervisorId && s.loadCurrent < s.loadMax)) })),
        );
      case "/supervisors":
        return supervisors.map((item) => ({
          supervisor_id: item.id,
          first_name: item.name,
          last_name: "",
          middle_name: null,
        }));
      case "/works/me": {
        const owner = supervisors.find((entry) => entry.students.some((student) => student.id === profile.student_id));
        const student = owner?.students.find((entry) => entry.id === profile.student_id);
        const topic = topics.find((entry) => entry.supervisor_id === owner?.id && entry.title === student?.topic);
        if (!student || !topic) return [];
        return [{ id: student.id, student_id: student.id, topic_id: topic.id, status: student.stage === "Завершено" ? "completed" : "active", progress_percent: student.progress, current_stage: dashboard.stages.find((stage) => stage.label === student.stage)?.backendStage ?? "in_progress", topic: { title: topic.title, supervisor_id: topic.supervisor_id } }];
      }
      case "/mock/student":
        return studentData();
      case "/department/supervisors":
        return structuredClone(departmentSupervisors());
      case "/department/applications":
        return departmentApplications();
      case "/applications/me":
        return structuredClone(
          applications.filter((item) => item.student_id === profile.student_id),
        );
      case "/supervisor/applications":
        return applications.filter((item) => topics.some((topic) => topic.id === item.topic_id && topic.supervisor_id === profile.supervisor_id)).map((item) => ({
          ...item,
          student: {
            id: item.student_id,
            full_name: item.student_name,
            group_name: item.student_group,
          },
          topic: { id: item.topic_id, title: item.topic_title },
        }));
      case "/workload/supervisors":
        return supervisors.map((item) => ({
          supervisor_id: item.id,
          full_name: item.name,
          department_name: item.degree,
          current_load: item.loadCurrent,
          max_students: item.loadMax,
        }));
      case "/dashboard/head":
        return {
          students_count: new Set([
            ...applications.map((item) => item.student_id),
            ...supervisors.flatMap((item) => item.students.map((student) => student.id)),
          ]).size,
          supervisors_count: supervisors.length,
          active_assignments: supervisors.flatMap((item) => item.students).filter(
            (student) => student.stage !== "Завершено",
          ).length,
          pending_applications: applications.filter(
            (item) => item.status === "pending",
          ).length,
          admitted_to_defense: dashboard.students.filter(
            (item) => item.stage === "Допуск к защите",
          ).length,
          recent_applications: departmentApplications(),
        };
      case "/supervisor/dashboard":
        return {
          supervisor_id: profile.supervisor_id,
          full_name: `${profile.last_name} ${profile.first_name}`,
          department_name: profile.department_name,
          current_load: dashboardSupervisor.loadCurrent,
          max_students: dashboardSupervisor.loadMax,
          available_places: Math.max(0, dashboardSupervisor.loadMax - dashboardSupervisor.loadCurrent),
          topics_count: topics.filter((topic) => topic.supervisor_id === dashboardSupervisor.id).length,
          students_count: dashboard.students.length,
          pending_applications: applications.filter(
            (item) => item.status === "pending",
          ).length,
        };
      case "/supervisor/assignments":
        return dashboard.students.map((item) => ({
          id: item.assignmentId,
          topic_id: item.topicId,
          progress_percent: item.progress,
          current_stage:
            dashboard.stages.find((stage) => stage.label === item.stage)
              ?.backendStage ?? "in_progress",
          current_stage_label: item.stage,
          status: item.status === "completed" ? "completed" : "active",
          updated_at: item.history[item.history.length - 1]?.date ?? "",
          student: {
            id: item.id,
            full_name: item.name,
            group_name: item.group,
          },
          topic: { id: item.topicId, title: item.topic },
          progress_history: item.history.map((entry) => ({
            changed_at: entry.date,
            current_stage:
              dashboard.stages.find((stage) => stage.label === entry.stage)
                ?.backendStage ?? "in_progress",
            progress_percent: item.progress,
            comment: entry.comment ?? null,
          })),
        }));
    }
  }
  if (method === "POST" && endpoint === "/mock/student/applications") {
    const { topicId } = JSON.parse(String(options.body)) as { topicId: number };
    const data = studentData();
    const topic = data.topics.find((entry) => entry.id === topicId);
    if (!topic?.available) throw new Error("Нет свободных мест");
    if (data.applications.some((entry) => entry.topicId === topicId && ["pending", "approved"].includes(entry.status))) throw new Error("Заявка уже подана");
    const existing = applications.find((entry) => entry.student_id === profile.student_id);
    if (!existing?.student_group || profile.student_id === null) throw new Error("Группа студента не найдена");
    applications.push({ id: Math.max(0, ...applications.map((entry) => entry.id)) + 1, student_id: profile.student_id, student_name: existing.student_name, student_group: existing.student_group, topic_id: topicId, topic_title: topic.title, status: "pending", motivation: null, created_at: new Date().toISOString() });
    return studentData();
  }
  const lifecycle = endpoint.match(/^\/mock\/topics\/(\d+)\/lifecycle$/);
  if (method === "PATCH" && lifecycle) {
    const topic = topics.find(t => t.id === Number(lifecycle[1]));
    const { action, reason } = JSON.parse(String(options.body)) as { action: string; reason?: string };
    if (!topic) throw new Error("Тема не найдена");
    const owner = profile.role === "nauchruk" && profile.supervisor_id === topic.supervisor_id;
    const head = profile.role === "zavkaf";
    if (action === "submit" && owner && ["draft", "rejected"].includes(topic.status)) {
      topic.status = "pending_review"; delete topic.reviewReason;
    } else if (action === "approve" && head && topic.status === "pending_review") {
      topic.status = "published"; delete topic.reviewReason;
    } else if (action === "reject" && head && topic.status === "pending_review") {
      if (!reason?.trim()) throw new Error("Укажите причину возврата");
      topic.status = "rejected"; topic.reviewReason = reason.trim();
    } else if (action === "archive" && head && topic.status === "published") {
      if (departmentTopics().find(t => t.id === topic.id)?.students.length || applications.some(a => a.topic_id === topic.id && a.status === "pending")) throw new Error("Есть закрепления или ожидающие заявки");
      topic.status = "archived";
    } else throw new Error("Действие недоступно");
    return structuredClone(departmentTopics().find(t => t.id === topic.id));
  }
  if (method === "POST" && endpoint === "/mock/supervisor/topics") {
    const input = JSON.parse(String(options.body)) as CreateSupervisorTopic & { fileNames: string[] };
    const owner = supervisors.find(s => s.id === profile.supervisor_id);
    if (!owner || !periods.some(p => p.id === input.period_id) || !input.title.trim() || input.title.trim().length > 500 || !input.description.trim() || input.description.trim().length > 2000 || !categories.includes(input.category) || !directions.includes(input.direction)) throw new Error("Проверьте поля формы");
    if (topics.some(t => t.supervisor_id === owner.id && t.title === input.title.trim())) throw new Error("Тема с таким названием уже существует");
    const id = Math.max(0, ...topics.map(t => t.id)) + 1;
    topics.push({ id, title: input.title.trim(), description: input.description.trim(), status: "draft", department_id: 1, supervisor_id: owner.id, company_name: null, supervisor_name: owner.name });
    topicMetadata.set(id, { capacity: 1, direction: input.direction, supervisorDetails: { period_id: input.period_id, requirements: input.requirements, category: input.category, fileNames: input.fileNames } });
    return structuredClone(supervisorTopics(owner.id).find(t => t.id === id));
  }
  if (method === "POST" && endpoint === "/department/topics") {
    const input = JSON.parse(String(options.body)) as CreateDepartmentTopic;
    const supervisor = supervisors.find((s) => s.id === input.supervisorId);
    if (
      !supervisor ||
      !input.title.trim() ||
      !input.knowledge.trim() ||
      !input.skills.trim() ||
      !directions.includes(input.direction) ||
      (input.group && !topicDirectories().groups.includes(input.group))
    )
      throw new Error("Проверьте поля формы");
    const id = Math.max(0, ...topics.map((t) => t.id)) + 1;
    topics.push({
      id,
      title: input.title.trim(),
      description: input.description.trim(),
      supervisor_id: supervisor.id,
      department_id: null,
      company_name: null,
      status: "draft",
      is_free: false,
    });
    topicMetadata.set(id, {
      capacity: 1,
      direction: input.direction,
      knowledge: input.knowledge,
      skills: input.skills,
      group: input.group,
    });
    return structuredClone(departmentTopics().find((t) => t.id === id));
  }
  const capacityRoute = endpoint.match(
    /^\/department\/topics\/(\d+)\/capacity$/,
  );
  if (method === "PATCH" && capacityRoute) {
    const topic = departmentTopics().find(
      (t) => t.id === Number(capacityRoute[1]),
    );
    const { capacity, studentId } = JSON.parse(String(options.body)) as {
      capacity: number;
      studentId: number | null;
    };
    if (
      !topic ||
      !Number.isSafeInteger(capacity) ||
      capacity <
        Math.max(1, topic.students.length + (studentId === null ? 0 : 1))
    )
      throw new Error("Недопустимая вместимость");
    const supervisor = supervisors.find((s) => s.id === topic.supervisorId);
    if (!supervisor) throw new Error("Руководитель не найден");
    if (studentId !== null) {
      const student = topicDirectories().students.find(
        (s) => s.id === studentId,
      );
      if (!student) throw new Error("Студент уже закреплён или недоступен");
      if (supervisor.loadCurrent >= supervisor.loadMax)
        throw new Error(
          "У руководителя нет свободных мест. Увеличьте его лимит в разделе «Руководители и студенты».",
        );
      assignStudent(topic.id, student, capacity);
      for (const application of applications) {
        if (application.student_id === student.id && application.status === "pending")
          application.status = application.topic_id === topic.id ? "approved" : "expired";
      }
    }
    topicMetadata.set(topic.id, {
      ...topicMetadata.get(topic.id),
      capacity,
      direction: topic.direction,
    });
    return structuredClone(departmentTopics().find((t) => t.id === topic.id));
  }
  const limitRoute = endpoint.match(
    /^\/department\/supervisors\/(\d+)\/limit$/,
  );
  if (method === "PATCH" && limitRoute) {
    const supervisor = supervisors.find(
      (entry) => entry.id === Number(limitRoute[1]),
    );
    const { limit } = JSON.parse(String(options.body)) as { limit: number };
    if (
      !supervisor ||
      !Number.isInteger(limit) ||
      limit < supervisor.loadCurrent ||
      limit > Math.max(20, supervisor.loadMax)
    ) {
      throw new Error("Недопустимый лимит студентов");
    }
    supervisor.loadMax = limit;
    refreshLoads();
    return structuredClone(
      departmentSupervisors().find((entry) => entry.id === supervisor.id),
    );
  }
  const departmentDecision = endpoint.match(
    /^\/department\/applications\/(\d+)\/(approve|reject)$/,
  );
  if (method === "PATCH" && departmentDecision) {
    const item = applications.find(
      (entry) => entry.id === Number(departmentDecision[1]),
    );
    if (!item || item.status !== "pending")
      throw new Error("Заявка недоступна");
    const input = JSON.parse(String(options.body)) as { comment: string };
    if (departmentDecision[2] === "reject" && !input.comment.trim())
      throw new Error("Укажите причину отказа");
    if (departmentDecision[2] === "approve") approveApplication(item);
    Object.assign(item, {
      status: departmentDecision[2] === "approve" ? "approved" : "rejected",
      decision_comment: input.comment,
    });
    return departmentApplications().find((entry) => entry.id === item.id);
  }
  const decision = endpoint.match(
    /^\/supervisor\/applications\/(\d+)\/(approve|reject)$/,
  );
  if (method === "PATCH" && decision) {
    const item = applications.find((entry) => entry.id === Number(decision[1]));
    if (!item || item.status !== "pending")
      throw new Error("Заявка недоступна");
    if (!topics.some((topic) => topic.id === item.topic_id && topic.supervisor_id === profile.supervisor_id)) throw new Error("Заявка недоступна");
    if (decision[2] === "approve") approveApplication(item);
    else item.status = "rejected";
    return structuredClone(item);
  }
  const progress = endpoint.match(
    /^\/supervisor\/assignments\/(\d+)\/progress$/,
  );
  if (method === "PATCH" && progress) {
    const item = dashboard.students.find(
      (entry) => entry.assignmentId === Number(progress[1]),
    );
    const input = JSON.parse(String(options.body)) as AssignmentProgressRequest;
    if (!item) throw new Error("Работа не найдена");
    item.stage =
      dashboard.stages.find(
        (stage) => stage.backendStage === input.current_stage,
      )?.label ?? item.stage;
    item.progress = input.progress_percent;
    item.status =
      input.current_stage === "defended"
        ? "completed"
        : input.current_stage === "in_progress"
          ? "in_progress"
          : "review";
    item.history.push({
      stage: item.stage,
      date: new Date().toISOString(),
      comment: input.comment ?? undefined,
    });
    const rosterStudent = dashboardSupervisor.students.find((student) => student.id === item.id);
    if (rosterStudent) {
      rosterStudent.stage = item.stage;
      rosterStudent.progress = item.progress;
    }
    return structuredClone(item);
  }
  throw new Error(`Mock API: ${method} ${endpoint} не реализован`);
}

export function mockRequest(endpoint: string, options: RequestInit): unknown {
  const result = handleMockRequest(endpoint, options);
  if ((options.method ?? "GET") !== "GET") persistMockState();
  return result;
}
