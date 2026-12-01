import { changeTopicLifecycle, topicStatusLabels } from "../../shared/api/topicLifecycle";
import { useMocks } from "../../shared/api/mockMode";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  X,
  Info,
} from "lucide-react";
import {
  fetchDepartmentTopics,
  fetchDepartmentTopicDirectories,
  createDepartmentTopic,
  updateDepartmentTopic,
} from "../../shared/api/departmentTopics";
import type {
  DepartmentTopic,
  TopicDirectories,
  CreateDepartmentTopic,
} from "../../entities/department/topics";
import { ExpandableTopic } from "./ExpandableTopic";
import "./ZavkaDashboardPage.css";
import "./ZavkaTopicsPage.css";
const PAGE_SIZE = 10;
const emptyForm = (): CreateDepartmentTopic => ({
  title: "",
  description: "",
  knowledge: "",
  skills: "",
  supervisorId: 0,
  direction: "",
  group: null,
});
const shortName = (name: string) => {
  const [first, ...rest] = name.split(/\s+/);
  return [first, ...rest.map((s) => s[0] + ".")].join(" ");
};
export function ZavkaTopicsPage() {
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<DepartmentTopic[]>([]),
    [dirs, setDirs] = useState<TopicDirectories | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState(""),
    [saving, setSaving] = useState(false);
  const [direction, setDirection] = useState(""),
    [supervisor, setSupervisor] = useState(""),
    [occupancy, setOccupancy] = useState(""),
    [page, setPage] = useState(1);
  const [panel, setPanel] = useState<"create" | "details" | "capacity" | null>(
      null,
    ),
    [selected, setSelected] = useState<number | null>(null),
    [menu, setMenu] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm),
    [capacity, setCapacity] = useState(1),
    [studentId, setStudentId] = useState<number | null>(null),
    [candidate, setCandidate] = useState<number | null>(null),
    [picker, setPicker] = useState(false),
    [search, setSearch] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([fetchDepartmentTopics(), fetchDepartmentTopicDirectories()])
      .then(([a, b]) => {
        if (active) {
          setItems(a);
          setDirs(b);
        }
      })
      .catch((e) => {
        if (active) setError(String(e.message ?? e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const current = items.find((t) => t.id === selected);
  const owner = dirs?.supervisors.find((s) => s.id === current?.supervisorId);
  const ownerFull =
    owner?.loadCurrent !== undefined &&
    owner.loadMax !== undefined &&
    owner.loadCurrent >= owner.loadMax;
  const filtered = items.filter(
    (t) =>
      (!direction || t.direction === direction) &&
      (!supervisor || String(t.supervisorId) === supervisor) &&
      (!occupancy ||
        (t.capacity !== null &&
          (occupancy === "free"
            ? t.students.length < t.capacity
            : t.students.length >= t.capacity))),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    visiblePage = Math.min(page, pages);
  const close = () => {
    if (!saving) {
      setPanel(null);
      setSaveError("");
      setPicker(false);
    }
  };
  const open = (t: DepartmentTopic, mode: "details" | "capacity") => {
    setReason("");
    setSelected(t.id);
    setPanel(mode);
    setMenu(null);
    setCapacity(t.capacity ?? Math.max(1, t.students.length));
    setStudentId(null);
    setCandidate(null);
    setPicker(false);
    setSearch("");
    setSaveError("");
  };
  async function decide(action: "approve" | "reject" | "archive") {
    if (!current || saving) return;
    setSaving(true); setSaveError("");
    try { const result = await changeTopicLifecycle(current.id, action, reason); setItems(prev => prev.map(t => t.id === result.id ? result : t)); setReason(""); }
    catch (e) { setSaveError(e instanceof Error ? e.message : "Ошибка согласования"); }
    finally { setSaving(false); }
  }
  async function save() {
    if (saving || (panel === "capacity" && studentId !== null && ownerFull))
      return;
    setSaving(true);
    setSaveError("");
    try {
      const result =
        panel === "create"
          ? await createDepartmentTopic(form)
          : await updateDepartmentTopic(selected!, capacity, studentId);
      setItems((prev) =>
        prev.some((t) => t.id === result.id)
          ? prev.map((t) => (t.id === result.id ? result : t))
          : [...prev, result],
      );
      if (studentId !== null)
        setDirs((prev) =>
          prev
            ? {
                ...prev,
                students: prev.students.filter((s) => s.id !== studentId),
                supervisors: prev.supervisors.map((s) =>
                  s.id === result.supervisorId && s.loadCurrent !== undefined
                    ? { ...s, loadCurrent: s.loadCurrent + 1 }
                    : s,
                ),
              }
            : prev,
        );
      setPanel(null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  }
  const field = (
    key: "title" | "description" | "knowledge" | "skills",
    label: string,
    placeholder: string,
    multi = false,
  ) => (
    <label>
      {label}
      {multi ? (
        <textarea
          required={key !== "description"}
          value={form[key]}
          placeholder={placeholder}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      ) : (
        <input
          required
          value={form[key]}
          placeholder={placeholder}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      )}
    </label>
  );
  const min = Math.max(
    1,
    (current?.students.length ?? 0) + (studentId === null ? 0 : 1),
  );
  return (
    <section className="zd zt">
      <header className="zd-heading zt-heading">
        <h1>Темы кафедры</h1>
        <button
          className="zt-primary"
          disabled={!dirs}
          onClick={() => {
            setForm(emptyForm());
            setStudentId(null);
            setSaveError("");
            setPanel("create");
          }}
        >
          <Plus size={18} /> Создать тему
        </button>
      </header>
      <div className="zt-filters">
        <label>
          Направление
          <select
            value={direction}
            onChange={(e) => {
              setDirection(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все</option>
            {dirs?.directions.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Научный руководитель
          <select
            value={supervisor}
            onChange={(e) => {
              setSupervisor(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все</option>
            {dirs?.supervisors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Занятость
          <select
            value={occupancy}
            onChange={(e) => {
              setOccupancy(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все</option>
            <option value="free">Есть свободные места</option>
            <option value="full">Нет свободных мест</option>
          </select>
        </label>
        <button
          className="zt-outline"
          onClick={() => {
            setDirection("");
            setSupervisor("");
            setOccupancy("");
            setPage(1);
          }}
        >
          <RotateCcw size={16} /> Сбросить фильтры
        </button>
      </div>
      <div className="zd-panel">
        {loading ? (
          <p className="zd-empty">Загрузка...</p>
        ) : error ? (
          <p role="alert" className="zd-empty">
            {error}
          </p>
        ) : (
          <>
            <div className="zd-table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Тема",
                      "Научный руководитель",
                      "Направление",
                      "Занятость",
                      "Закреплённые студенты",
                      "Действия",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered
                    .slice(
                      (visiblePage - 1) * PAGE_SIZE,
                      visiblePage * PAGE_SIZE,
                    )
                    .map((t) => (
                      <tr key={t.id}>
                        <td className="zt-title">
                          <ExpandableTopic title={t.title} />
                          {t.status && <small className="zd-muted">{topicStatusLabels[t.status]}</small>}
                        </td>
                        <td className="zd-name">
                          {shortName(t.supervisorName)}
                        </td>
                        <td>{t.direction ?? "Нет данных"}</td>
                        <td>
                          {t.capacity === null
                            ? "Нет данных"
                            : `${t.students.length} из ${t.capacity}`}
                        </td>
                        <td>
                          {t.students.length ? (
                            t.students.map((s) => (
                              <div className="zd-name" key={s.id}>
                                {shortName(s.name)}
                              </div>
                            ))
                          ) : (
                            <em className="zd-muted">
                              Нет закреплённых студентов
                            </em>
                          )}
                        </td>
                        <td>
                          <button
                            className="zd-icon-button"
                            aria-label="Действия с темой"
                            aria-expanded={menu === t.id}
                            onClick={() => setMenu(menu === t.id ? null : t.id)}
                          >
                            <ChevronDown size={16} />
                          </button>
                          {menu === t.id && (
                            <div className="zt-menu">
                              <button onClick={() => open(t, "details")}>
                                Детали темы
                              </button>
                              <button onClick={() => open(t, "capacity")}>
                                Вместимость темы
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!filtered.length && <p className="zd-empty">Темы не найдены</p>}
            <div className="zt-pagination">
              <button
                className="zd-icon-button"
                disabled={visiblePage === 1}
                onClick={() => {
                  setPage(visiblePage - 1);
                  setMenu(null);
                }}
                aria-label="Назад"
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  className={
                    visiblePage === i + 1 ? "zt-primary" : "zd-icon-button"
                  }
                  onClick={() => {
                    setPage(i + 1);
                    setMenu(null);
                  }}
                >
                  {i + 1}
                </button>
              ))}
              <button
                className="zd-icon-button"
                disabled={visiblePage === pages}
                onClick={() => {
                  setPage(visiblePage + 1);
                  setMenu(null);
                }}
                aria-label="Далее"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </div>
      {panel && (
        <div className="zd-overlay" onClick={close}>
          <aside
            className={`zd-drawer zt-drawer ${panel === "create" ? "zt-create" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={
              panel === "create"
                ? "Создание темы"
                : panel === "details"
                  ? "Детали темы"
                  : "Вместимость темы"
            }
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
          >
            <header className="zd-toolbar">
              <h2>
                {panel === "create"
                  ? "Создание темы"
                  : panel === "details"
                    ? "Детали темы"
                    : "Вместимость темы"}
              </h2>
              <button
                autoFocus
                className="zd-icon-button"
                onClick={close}
                aria-label="Закрыть"
              >
                <X size={20} />
              </button>
            </header>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="zt-form"
            >
              <div className="zt-body">
                {panel === "create" ? (
                  <>
                    <div className="zt-info">
                      <Info size={20} />
                      <div>
                        <strong>Перед созданием темы</strong>
                        <p>
                          Тема должна соответствовать направлению кафедры. Поля
                          со звёздочкой обязательны.
                        </p>
                      </div>
                    </div>
                    {field("title", "Название темы *", "Введите название темы")}
                    {field(
                      "description",
                      "Описание темы",
                      "Кратко опишите задачу и цель темы",
                      true,
                    )}
                    <div className="zt-two">
                      {field(
                        "knowledge",
                        "Требуемые знания *",
                        "Напр: Алгоритмы",
                        true,
                      )}
                      {field(
                        "skills",
                        "Требуемые навыки *",
                        "Напр: Python, Git",
                        true,
                      )}
                    </div>
                    <label>
                      Руководитель
                      <select
                        required
                        value={form.supervisorId || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            supervisorId: Number(e.target.value),
                          })
                        }
                      >
                        <option value="">Выберите руководителя</option>
                        {dirs?.supervisors.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="zt-two">
                      <label>
                        Направление
                        <select
                          required
                          value={form.direction}
                          onChange={(e) =>
                            setForm({ ...form, direction: e.target.value })
                          }
                        >
                          <option value="">Выберите направление</option>
                          {dirs?.directions.map((d) => (
                            <option key={d}>{d}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Группа (необяз.)
                        <select
                          value={form.group ?? ""}
                          onChange={(e) =>
                            setForm({ ...form, group: e.target.value || null })
                          }
                        >
                          <option value="">Все группы</option>
                          {dirs?.groups.map((g) => (
                            <option key={g}>{g}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </>
                ) : (
                  current && (
                    <>
                      <div className="zt-summary">
                        <strong className="zd-name">{current.title}</strong>
                        {panel === "capacity" && (
                          <p>{current.supervisorName}</p>
                        )}
                      </div>
                      {panel === "details" && (
                        <>
                          <div className="zt-card">
                            <small>Научный руководитель</small>
                            <strong className="zd-name">
                              {current.supervisorName}
                            </strong>
                          </div>
                          <div className="zt-card">
                            <small>Направление</small>
                            <strong>{current.direction ?? "Нет данных"}</strong>
                          </div>
                        </>
                      )}
                      <div className="zt-three">
                        {[
                          [
                            panel === "capacity"
                              ? "Текущая вместимость"
                              : "Количество мест",
                            current.capacity ?? "—",
                          ],
                          ["Занято мест", current.students.length],
                          [
                            "Свободные места",
                            current.capacity === null
                              ? "—"
                              : Math.max(
                                  0,
                                  current.capacity - current.students.length,
                                ),
                          ],
                        ].map(([label, value]) => (
                          <div className="zt-card" key={label}>
                            <small>{label}</small>
                            <b>{value}</b>
                          </div>
                        ))}
                      </div>
                      {panel === "capacity" && (
                        <>
                          <strong>Максимальное количество студентов</strong>
                          <div className="zt-step">
                            <button
                              type="button"
                              disabled={capacity <= min}
                              onClick={() => setCapacity(capacity - 1)}
                            >
                              −
                            </button>
                            <b>{capacity}</b>
                            <button
                              type="button"
                              onClick={() => setCapacity(capacity + 1)}
                            >
                              +
                            </button>
                          </div>
                          <p className="zd-muted">
                            Останется свободных мест:{" "}
                            <strong className="zd-positive">
                              {capacity -
                                current.students.length -
                                (studentId === null ? 0 : 1)}
                            </strong>
                          </p>
                        </>
                      )}
                      <strong>
                        {panel === "capacity"
                          ? "Кто уже работает над темой"
                          : "Закреплённые студенты"}
                      </strong>
                      <div className="zt-card">
                        {current.students.length ? (
                          current.students.map((s) => (
                            <div className="zt-person" key={s.id}>
                              <strong className="zd-name">{s.name}</strong>
                              <span>{s.group}</span>
                            </div>
                          ))
                        ) : (
                          <em>Нет закреплённых студентов</em>
                        )}
                      </div>
                      {panel === "details" ? (
                        <>
                          {current.status && <p>Статус: {topicStatusLabels[current.status]}</p>}
                          {current.reviewReason && <p>Причина возврата: {current.reviewReason}</p>}
                          {useMocks && current.status === "pending_review" && <div className="zt-card">
                            <button type="button" className="zt-primary" disabled={saving} onClick={() => void decide("approve")}>Утвердить</button>
                            <label>Причина возврата<textarea value={reason} onChange={e => setReason(e.target.value)} /></label>
                            <button type="button" className="zt-outline" disabled={saving || !reason.trim()} onClick={() => void decide("reject")}>Вернуть на доработку</button>
                          </div>}
                          {useMocks && current.status === "published" && <button type="button" className="zt-outline" disabled={saving || !!current.students.length} onClick={() => void decide("archive")}>Архивировать</button>}
                          <strong>Описание темы ВКР</strong>
                          <div className="zt-card">
                            {current.description ||
                              "Описание темы не заполнено"}
                          </div>
                        </>
                      ) : (
                        <>
                          <strong>Назначить студента</strong>
                          {ownerFull && (
                            <p role="status" className="zd-muted">
                              Лимит руководителя исчерпан. Увеличьте его в
                              разделе «Руководители и студенты».
                            </p>
                          )}
                          {studentId !== null ? (
                            <div className="zt-person">
                              {
                                dirs?.students.find((s) => s.id === studentId)
                                  ?.name
                              }
                              <button
                                type="button"
                                className="zt-outline"
                                onClick={() => setStudentId(null)}
                              >
                                Отменить
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="zt-outline"
                              disabled={
                                ownerFull || (useMocks && current.status !== "published") || capacity <= current.students.length
                              }
                              onClick={() => setPicker(!picker)}
                            >
                              <Plus size={16} /> Назначить студента
                            </button>
                          )}
                          {picker && (
                            <div className="zt-card">
                              <strong>Выберите студента</strong>
                              <input
                                placeholder="Поиск по ФИО или группе"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                              />
                              {dirs?.students
                                .filter((s) =>
                                  `${s.name} ${s.group}`
                                    .toLowerCase()
                                    .includes(search.toLowerCase()),
                                )
                                .map((s) => (
                                  <label className="zt-person" key={s.id}>
                                    <input
                                      type="radio"
                                      name="student"
                                      checked={candidate === s.id}
                                      onChange={() => setCandidate(s.id)}
                                    />
                                    {s.name}
                                    <span>{s.group}</span>
                                  </label>
                                ))}
                              <div className="zt-two">
                                <button
                                  type="button"
                                  className="zt-outline"
                                  onClick={() => setPicker(false)}
                                >
                                  Отмена
                                </button>
                                <button
                                  type="button"
                                  className="zt-primary"
                                  disabled={candidate === null}
                                  onClick={() => {
                                    setStudentId(candidate);
                                    setPicker(false);
                                  }}
                                >
                                  Назначить
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )
                )}
                {saveError && <p role="alert">{saveError}</p>}
              </div>
              {panel !== "details" && (
                <footer className="zt-actions">
                  <button
                    type="button"
                    className="zt-outline"
                    disabled={saving}
                    onClick={close}
                  >
                    Отмена
                  </button>
                  <button
                    className="zt-primary"
                    disabled={
                      saving || picker || (studentId !== null && ownerFull)
                    }
                    type="submit"
                  >
                    {saving
                      ? "Сохранение..."
                      : panel === "create"
                        ? "Создать тему"
                        : "Сохранить"}
                  </button>
                </footer>
              )}
            </form>
          </aside>
        </div>
      )}
    </section>
  );
}
