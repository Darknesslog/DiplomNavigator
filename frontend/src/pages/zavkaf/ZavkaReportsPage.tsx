import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { APP_ROUTES } from "../../app/routes";
import { fetchSupervisors } from "../../shared/api/supervisors";
import {
  fetchDepartmentTopicDirectories,
  fetchDepartmentTopics,
} from "../../shared/api/departmentTopics";
import { fetchDepartmentApplications } from "../../shared/api/departmentApplications";
import type { DepartmentSupervisor } from "../../entities/department/supervisors";
import type {
  DepartmentTopic,
  TopicDirectories,
} from "../../entities/department/topics";
import type { DepartmentApplication } from "../../entities/department/dashboard";
import { ExpandableTopic } from "./ExpandableTopic";
import "./ZavkaDashboardPage.css";
import "./ZavkaReportsPage.css";

type Tab = "students" | "supervisors" | "load";
const tabs: { id: Tab; label: string }[] = [
  { id: "students", label: "По студентам" },
  { id: "supervisors", label: "По руководителям" },
  { id: "load", label: "По нагрузке" },
];
const PAGE_SIZE = 10;
const unique = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
const shortName = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((part, i) => (i ? `${part[0]}.` : part))
    .join(" ");
const free = (s: DepartmentSupervisor) =>
  Math.max(0, s.loadMax - s.loadCurrent);
const percent = (s: DepartmentSupervisor) =>
  s.loadMax > 0 ? Math.round((s.loadCurrent / s.loadMax) * 100) : null;
interface StudentRow {
  id: number;
  name: string;
  group: string;
  supervisor?: DepartmentSupervisor;
  topic?: string;
  stage?: string;
  date?: string;
}
interface ReportData {
  supervisors: DepartmentSupervisor[];
  topics: DepartmentTopic[];
  directories: TopicDirectories;
  applications: DepartmentApplication[];
}
function studentsOf(data: ReportData): StudentRow[] {
  const rows = new Map<number, StudentRow>();
  const latest = new Map<number, DepartmentApplication>();
  for (const a of data.applications)
    if (
      !latest.has(a.student_id) ||
      a.created_at > latest.get(a.student_id)!.created_at
    )
      latest.set(a.student_id, a);
  for (const s of data.directories.students)
    rows.set(s.id, { id: s.id, name: s.name, group: s.group });
  for (const owner of data.supervisors)
    for (const s of owner.students)
      rows.set(s.id, {
        id: s.id,
        name: s.name,
        group: s.group,
        supervisor: owner,
        topic: s.topic,
        stage: s.stage,
      });
  for (const s of rows.values()) s.date = latest.get(s.id)?.created_at;
  return [...rows.values()];
}
export function ZavkaReportsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<ReportData | null>(null),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("students"),
    [group, setGroup] = useState(""),
    [stage, setStage] = useState(""),
    [period, setPeriod] = useState(""),
    [sort, setSort] = useState("asc"),
    [page, setPage] = useState(1);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSupervisors(),
      fetchDepartmentTopics(),
      fetchDepartmentTopicDirectories(),
      fetchDepartmentApplications(),
    ])
      .then(([supervisors, topics, directories, applications]) => {
        if (active) setData({ supervisors, topics, directories, applications });
      })
      .catch((e: unknown) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "Не удалось загрузить отчёты",
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const reset = () => {
    setGroup("");
    setStage("");
    setPeriod("");
    setSort("asc");
    setPage(1);
  };
  const students = data ? studentsOf(data) : [];
  const groups = unique(students.map((s) => s.group));
  const stages = unique(students.flatMap((s) => (s.stage ? [s.stage] : [])));
  const years = unique(
    students.flatMap((s) => (s.date ? [s.date.slice(0, 4)] : [])),
  ).reverse();
  const filtered = students.filter(
    (s) =>
      (!group || s.group === group) &&
      (!stage || s.stage === stage) &&
      (!period || s.date?.startsWith(period)),
  );
  const compare = (a: string, b: string) =>
    a.localeCompare(b, "ru") * (sort === "desc" ? -1 : 1);
  const studentRows = [...filtered].sort(
    (a, b) =>
      compare(
        sort === "group" ? a.group : a.name,
        sort === "group" ? b.group : b.name,
      ) || a.name.localeCompare(b.name, "ru"),
  );
  const owners = (data?.supervisors ?? [])
    .filter(
      (s) =>
        !(group || stage || period) ||
        filtered.some((x) => x.supervisor?.id === s.id),
    )
    .sort((a, b) =>
      sort === "load"
        ? (percent(b) ?? -1) - (percent(a) ?? -1)
        : compare(a.name, b.name),
    );
  const count = tab === "students" ? studentRows.length : owners.length,
    pages = Math.max(1, Math.ceil(count / PAGE_SIZE)),
    current = Math.min(page, pages),
    start = (current - 1) * PAGE_SIZE;
  const capacity = owners.reduce((n, s) => n + s.loadMax, 0),
    occupied = owners.reduce((n, s) => n + s.loadCurrent, 0);
  const direction = (s: DepartmentSupervisor) =>
    unique(
      (data?.topics ?? [])
        .filter((t) => t.supervisorId === s.id)
        .flatMap((t) => (t.direction ? [t.direction] : [])),
    ).join(", ") || "Нет данных";
  const open = (owner: DepartmentSupervisor, student?: StudentRow) =>
    navigate(APP_ROUTES.zavkaf.supervisors, {
      state: { reportSupervisorId: owner.id, reportStudentId: student?.id },
    });
  const filter = (
    label: string,
    value: string,
    values: string[],
    set: (v: string) => void,
  ) => (
    <label>
      {label}
      <select
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setPage(1);
        }}
      >
        <option value="">Все</option>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const headers =
    tab === "students"
      ? [
          "ФИО студента",
          "Группа",
          "Руководитель",
          "Тема ВКР",
          "Текущий этап",
          "Дата",
        ]
      : tab === "supervisors"
        ? ["ФИО руководителя", "Направление", "Студентов", "Темы", "Статус"]
        : [
            "ФИО руководителя",
            "Направление",
            "Вместимость",
            "Занято",
            "Загрузка",
            "Статус",
          ];
  return (
    <section className="zd zr">
      <header className="zd-heading">
        <h1>Отчёты</h1>
      </header>
      <div className="zr-tabs" role="group" aria-label="Вид отчёта">
        {tabs.map((t) => (
          <button
            key={t.id}
            aria-pressed={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setSort("asc");
              setPage(1);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {error ? (
        <div role="alert" className="zd-empty">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setAttempt((a) => a + 1);
            }}
          >
            Повторить
          </button>
        </div>
      ) : !data ? (
        <p className="zd-empty">Загрузка...</p>
      ) : (
        <>
          {tab === "load" && (
            <div className="zd-stats">
              {[
                ["Всего руководителей", owners.length, "Руководители в отчёте"],
                ["Занято мест", occupied, `из ${capacity} мест`],
                [
                  "Свободно мест",
                  owners.reduce((n, s) => n + free(s), 0),
                  "Доступно для назначения студентов",
                ],
                [
                  "Полная нагрузка",
                  owners.filter((s) => free(s) === 0).length,
                  "Руководители без свободных мест",
                ],
              ].map(([label, value, note]) => (
                <div className="zd-card" key={label}>
                  <div className="zd-card-label">{label}</div>
                  <strong>{value}</strong>
                  <p className="zd-muted">{note}</p>
                </div>
              ))}
            </div>
          )}
          <div className="zr-filters">
            {filter("Период (год заявки)", period, years, setPeriod)}
            {filter("Группа", group, groups, setGroup)}
            {filter("Этап", stage, stages, setStage)}
            <label className="zr-sort">
              <span className="zr-sr">Сортировка</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="asc">Сортировка: от А до Я</option>
                <option value="desc">Сортировка: от Я до А</option>
                {tab === "students" ? (
                  <option value="group">По группе</option>
                ) : (
                  <option value="load">По нагрузке</option>
                )}
              </select>
            </label>
            <button className="zr-reset" onClick={reset}>
              <RotateCcw size={16} /> Сбросить фильтры
            </button>
          </div>
          <div className="zd-panel">
            <div className="zd-table-scroll">
              <table className={`zr-table zr-${tab}`}>
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={h}>
                        {i === 0 ? (
                          <button
                            onClick={() => {
                              setSort(sort === "asc" ? "desc" : "asc");
                              setPage(1);
                            }}
                          >
                            {h}{" "}
                            {sort === "asc" ? "↑" : sort === "desc" ? "↓" : ""}
                          </button>
                        ) : (
                          h
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tab === "students"
                    ? studentRows.slice(start, start + PAGE_SIZE).map((s) => (
                        <tr key={s.id}>
                          <td>
                            {s.supervisor ? (
                              <button
                                className="zr-link"
                                onClick={() => open(s.supervisor!, s)}
                              >
                                {shortName(s.name)}
                              </button>
                            ) : (
                              shortName(s.name)
                            )}
                          </td>
                          <td>{s.group || "—"}</td>
                          <td>
                            {s.supervisor ? (
                              <button
                                className="zr-link"
                                onClick={() => open(s.supervisor!)}
                              >
                                {shortName(s.supervisor.name)}
                              </button>
                            ) : (
                              <span className="zd-status rejected">
                                Не назначен
                              </span>
                            )}
                          </td>
                          <td>
                            {s.topic ? (
                              <ExpandableTopic title={s.topic} />
                            ) : (
                              <span className="zd-muted">
                                Нет закреплённой темы
                              </span>
                            )}
                          </td>
                          <td>
                            {s.stage ? (
                              <span className="zd-status zr-blue">
                                {s.stage}
                              </span>
                            ) : (
                              <span className="zd-muted">Нет данных</span>
                            )}
                          </td>
                          <td>
                            {s.date
                              ? new Date(s.date).toLocaleDateString("ru-RU")
                              : "—"}
                          </td>
                        </tr>
                      ))
                    : owners.slice(start, start + PAGE_SIZE).map((s) => (
                        <tr key={s.id}>
                          <td>
                            <button className="zr-link" onClick={() => open(s)}>
                              {shortName(s.name)}
                            </button>
                          </td>
                          <td>{direction(s)}</td>
                          {tab === "supervisors" ? (
                            <>
                              <td>{s.loadCurrent}</td>
                              <td>{s.topics.length} всего</td>
                            </>
                          ) : (
                            <>
                              <td>{s.loadMax} мест</td>
                              <td>
                                <strong>
                                  {s.loadCurrent} / {s.loadMax} занято
                                </strong>
                                <small>
                                  {free(s)
                                    ? `Свободно: ${free(s)}`
                                    : "Мест нет"}
                                </small>
                              </td>
                              <td>
                                <strong>
                                  {percent(s) === null ? "—" : `${percent(s)}%`}
                                </strong>
                              </td>
                            </>
                          )}
                          <td>
                            <span
                              className={`zd-status ${free(s) === 0 ? "pending" : "zr-blue"}`}
                            >
                              {free(s) === 0
                                ? "Полная нагрузка"
                                : "Есть свободные места"}
                            </span>
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
            {!count && (
              <p className="zd-empty">Нет данных по выбранным фильтрам</p>
            )}
            <footer className="zr-footer">
              <span>
                Показано {Math.min(PAGE_SIZE, Math.max(0, count - start))} из{" "}
                {count}
              </span>
              <div>
                <button
                  className="zd-icon-button"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
                  aria-label="Назад"
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: pages }, (_, i) => (
                  <button
                    key={i}
                    className={`zd-icon-button ${current === i + 1 ? "zr-active" : ""}`}
                    aria-current={current === i + 1 ? "page" : undefined}
                    onClick={() => setPage(i + 1)}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  className="zd-icon-button"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
                  aria-label="Далее"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </footer>
          </div>
          <p className="zr-note">
            Отчёт по доступным данным. Дата — последняя заявка студента;
            нагрузка — общая нагрузка руководителя. Количество активных тем
            отдельно не предоставляется.
          </p>
        </>
      )}
    </section>
  );
}
