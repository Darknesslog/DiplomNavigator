import type { DepartmentApplication } from "../../entities/department/dashboard";
import type { DepartmentSupervisor } from "../../entities/department/supervisors";
import type {
  DepartmentTopic,
  TopicDirectories,
} from "../../entities/department/topics";

export type DocumentKind = "assignment" | "defense";
export const documentKinds = [
  {
    id: "assignment",
    title: "Закрепление темы",
    description:
      "Приказ об утверждении тем выпускных квалификационных работ и назначении руководителей",
  },
  {
    id: "defense",
    title: "Допуск к защите",
    description:
      "Распоряжение о допуске студентов к защите ВКР по результатам предзащиты",
  },
] as const;
export const statusLabels = {
  pending: "На рассмотрении",
  approved: "Одобрена",
  rejected: "Отклонена",
  withdrawn: "Отозвана",
  expired: "Истекла",
  unknown: "Нет данных",
} as const;
export interface DocumentRow {
  id: number;
  name: string;
  group: string;
  topic?: string;
  supervisorId?: number;
  supervisor?: string;
  status: keyof typeof statusLabels;
  stage?: string;
  assigned: boolean;
}
export function buildDocumentRows(
  supervisors: DepartmentSupervisor[],
  topics: DepartmentTopic[],
  directories: TopicDirectories,
  applications: DepartmentApplication[],
): DocumentRow[] {
  const rows = new Map<number, DocumentRow>();
  for (const s of directories.students)
    rows.set(s.id, { ...s, status: "unknown", assigned: false });
  const latest = new Map<number, DepartmentApplication>();
  for (const a of applications) {
    const prev = latest.get(a.student_id);
    if (
      !prev ||
      a.created_at > prev.created_at ||
      (a.created_at === prev.created_at && a.id > prev.id)
    )
      latest.set(a.student_id, a);
  }
  for (const a of latest.values()) {
    const old = rows.get(a.student_id);
    const t = topics.find((t) => t.id === a.topic_id);
    rows.set(a.student_id, {
      id: a.student_id,
      name: a.student_name || old?.name || "Нет данных",
      group: a.student_group || old?.group || "",
      topic: t?.title || a.topic_title,
      supervisorId: t?.supervisorId,
      supervisor: t?.supervisorName || a.supervisor_name,
      status: a.status,
      assigned: false,
    });
  }
  for (const owner of supervisors)
    for (const s of owner.students) {
      const topic = topics.find(
        (t) =>
          t.supervisorId === owner.id && t.students.some((x) => x.id === s.id),
      );
      const a = applications
        .filter(
          (a) => a.student_id === s.id && topic && a.topic_id === topic.id,
        )
        .sort(
          (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
        )[0];
      rows.set(s.id, {
        id: s.id,
        name: s.name,
        group: s.group,
        topic: topic?.title || s.topic,
        supervisorId: owner.id,
        supervisor: owner.name,
        status: a?.status ?? "unknown",
        stage: s.stage,
        assigned: true,
      });
    }
  return [...rows.values()];
}
export function eligibility(
  row: DocumentRow,
  kind: DocumentKind,
): string | null {
  if (!row.topic || !row.supervisor || !row.group || row.name === "Нет данных")
    return "Недостаточно данных";
  if (kind === "assignment")
    return row.status === "approved" ? null : "Требуется одобренная заявка";
  return row.assigned &&
    (row.stage === "Допуск к защите" || row.stage === "admitted_to_defense")
    ? null
    : "Нет подтверждённого допуска к защите";
}
