import { SupervisorSearch } from "./SupervisorSearch";
import { useEffect, useState } from "react";
import {
  fetchSupervisorTopics,
  createSupervisorTopic,
  fetchTopicPeriods,
} from "../../shared/api/supervisorTopics";
import { fetchSupervisorDashboard } from "../../shared/api/supervisorDashboard";
import type {
  SupervisorTopic,
  CreateSupervisorTopic,
  TopicPeriod,
} from "../../entities/topic/supervisorTopics";
import type { DashboardStudent } from "../../entities/work/supervisorDashboard";
import { DataTable, Filter, Status } from "./SupervisorTables";
import { statusLabels } from "./supervisorStatus";
import type { Column } from "./SupervisorTables";
import "./SupervisorDashboardPage.css";
import "./SupervisorStudentsPage.css";
import "./SupervisorManagement.css";
const availability = (t: SupervisorTopic) =>
  t.status === "draft"
    ? "Черновик"
    : t.status === "published" && !t.is_reserved
      ? "Свободна"
      : t.status === "published"
        ? "Занята"
        : "Недоступна";
function Availability({ topic }: { topic: SupervisorTopic }) {
  return (
    <span
      className={`sd-pill ${availability(topic) === "Свободна" ? "green" : "yellow"}`}
    >
      {availability(topic)}
    </span>
  );
}
export function SupervisorTopicsPage({
  initialTopicId = null,
  onOpenStudent,
  refreshKey = true,
}: {
  initialTopicId?: number | null;
  onOpenStudent: (id: number) => void;
  refreshKey?: boolean;
}) {
  const [periods, setPeriods] = useState<TopicPeriod[] | null>(null);
  const [topics, setTopics] = useState<SupervisorTopic[] | null>(null);
  const [students, setStudents] = useState<DashboardStudent[]>([]);
  const [error, setError] = useState("");
  const [view, setView] = useState<number | "create" | null>(initialTopicId);
  const [search, setSearch] = useState("");
  const [available, setAvailable] = useState("");
  const [order, setOrder] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSupervisorTopics(),
      fetchSupervisorDashboard(),
      fetchTopicPeriods(),
    ])
      .then(([t, d, periodOptions]) => {
        if (active) {
          setPeriods(periodOptions);
          setTopics(t);
          setStudents(d.students);
          setError("");
        }
      })
      .catch(() => {
        if (active) setError("Не удалось загрузить темы");
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);
  if (error) return <p role="alert">{error}</p>;
  if (!topics || !periods) return <p>Загрузка…</p>;
  if (view === "create")
    return (
      <TopicForm
        periods={periods}
        onCancel={() => setView(null)}
        onCreated={(t) => {
          setTopics((p) => [...(p ?? []), t]);
          setSearch("");
          setAvailable("");
          setView(t.id);
        }}
      />
    );
  const back = (
    <button className="sd-link ss-back" onClick={() => setView(null)}>
      ← Назад к моим темам
    </button>
  );
  if (view !== null) {
    const t = topics.find((t) => t.id === view);
    if (!t)
      return (
        <div>
          {back}
          <p>Тема не найдена</p>
        </div>
      );
    const assigned = students.filter((s) => s.topicId === t.id);
    const cols: Column<DashboardStudent>[] = [
      {
        label: "Студент",
        value: (s) => s.name,
        render: (s) => (
          <button className="sd-link" onClick={() => onOpenStudent(s.id)}>
            {s.name}
          </button>
        ),
      },
      { label: "Группа", value: (s) => s.group },
      { label: "Текущий этап", value: (s) => s.stage },
      {
        label: "Статус",
        value: (s) => statusLabels[s.status],
        render: (s) => <Status status={s.status} />,
      },
    ];
    return (
      <div className="sd sm">
        {back}
        <h1>{t.title}</h1>
        <section className="sd-panel sm-topic-info">
          {[
            ["Доступность", <Availability topic={t} />],
            ["Количество назначенных студентов", assigned.length],
            ["Описание", t.description],
            ["Категория", t.category ?? "—"],
            ["Код программы", t.program_code ?? "—"],
          ].map(([k, v], i) => (
            <div key={i}>
              <span>{k}</span>
              <div>{v}</div>
            </div>
          ))}
        </section>
        <h2>Назначенные студенты</h2>
        <section className="sd-panel">
          <DataTable rows={assigned} columns={cols} rowKey={(s) => s.id} />
        </section>
      </div>
    );
  }
  const filtered = topics.filter(
    (t) =>
      t.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (!available || availability(t) === available),
  );
  const cols: Column<SupervisorTopic>[] = [
    {
      label: "Название темы",
      value: (t) => t.title,
      render: (t) => (
        <button className="sd-link" onClick={() => setView(t.id)}>
          {t.title}
        </button>
      ),
    },
    {
      label: "Доступность",
      value: availability,
      render: (t) => <Availability topic={t} />,
    },
    { label: "Назначенные студенты", value: (t) => students.filter((s) => s.topicId === t.id).length },
    {
      label: "Действия",
      value: () => "",
      sortable: false,
      render: (t) => (
        <button className="sd-link" onClick={() => setView(t.id)}>
          Подробнее
        </button>
      ),
    },
  ];
  return (
    <div className="sd sm">
      <div className="sm-title">
        <h1>Мои темы</h1>
        <button className="ss-primary" onClick={() => setView("create")} disabled={!periods.length}>
          ＋ Создать тему
        </button>
      </div>
      {!periods.length && <p>Для создания темы нужен учебный период.</p>}
      <section className="sd-panel">
        <div className="sm-filters">
          <label>
            Поиск
            <SupervisorSearch
              value={search}
              onChange={setSearch}
              placeholder="Название темы"
            />
          </label>
          <Filter
            label="Доступность"
            value={available}
            options={["Свободна", "Занята", "Недоступна", "Черновик"]}
            onChange={setAvailable}
          />
          <label>
            Сортировка
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="">Название А–Я</option>
              <option value="desc">Название Я–А</option>
            </select>
          </label>
          <button
            className="ss-secondary"
            onClick={() => {
              setSearch("");
              setAvailable("");
              setOrder("");
            }}
          >
            ↻ Сбросить фильтры
          </button>
        </div>
        <DataTable
          key={JSON.stringify([search, available, order])}
          rows={filtered}
          columns={cols}
          rowKey={(t) => t.id}
          descending={order === "desc"}
        />
      </section>
    </div>
  );
}
function TopicForm({
  periods,
  onCancel,
  onCreated,
}: {
  periods: TopicPeriod[];
  onCancel: () => void;
  onCreated: (t: SupervisorTopic) => void;
}) {
  const [form, setForm] = useState<CreateSupervisorTopic>({
    period_id: periods[0]?.id ?? 0,
    title: "",
    description: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (
    k: Exclude<keyof CreateSupervisorTopic, "period_id">,
    v: string,
  ) => setForm((p) => ({ ...p, [k]: v }));
  async function save() {
    if (!form.period_id || !form.title.trim() || !form.description.trim()) {
      setError("Укажите учебный период, название и описание");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onCreated(await createSupervisorTopic(form));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось создать тему");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sd sm sm-create">
      <button className="sd-link ss-back" onClick={onCancel}>
        ← Назад к списку тем
      </button>
      <h1>Создание новой темы</h1>
      <form
        className="sd-panel sm-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Учебный период
          <select
            required
            value={form.period_id}
            onChange={(e) =>
              setForm((p) => ({ ...p, period_id: Number(e.target.value) }))
            }
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Название темы
          <input
            required
            maxLength={500}
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Название ВКР"
          />
        </label>
        <label>
          Описание темы
          <textarea
            required
            maxLength={2000}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Основные задачи и ожидаемые результаты"
          />
        </label>
        <label>
          Категория
          <input maxLength={100} value={form.category ?? ""}
            onChange={(e) => set("category", e.target.value)} />
        </label>
        <label>
          Код программы
          <input placeholder="09.03.02" value={form.program_code ?? ""}
            onChange={(e) => set("program_code", e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="sm-error">
            {error}
          </p>
        )}
        <footer>
          <button className="ss-primary" disabled={busy}>
            Создать тему
          </button>
          <button
            type="button"
            className="ss-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Отмена
          </button>
        </footer>
      </form>
    </div>
  );
}
