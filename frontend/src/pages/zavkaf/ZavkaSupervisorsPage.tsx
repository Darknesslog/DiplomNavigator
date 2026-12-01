import { useLocation } from "react-router-dom";
import { Fragment, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  fetchSupervisors,
  updateSupervisorLimit,
} from "../../shared/api/supervisors";
import type {
  DepartmentStudent,
  DepartmentSupervisor,
} from "../../entities/department/supervisors";
import { ExpandableTopic } from "./ExpandableTopic";
import "./ZavkaDashboardPage.css";
import "./ZavkaSupervisorsPage.css";

const PAGE_SIZE = 10;
const shortName = (name: string) => {
  const [surname, ...parts] = name.trim().split(/\s+/);
  return [surname, ...parts.map((part) => `${part[0]}.`)].join(" ");
};
const percentage = (item: DepartmentSupervisor) =>
  item.loadMax ? Math.round((item.loadCurrent / item.loadMax) * 100) : 0;

function Load({ item }: { item: DepartmentSupervisor }) {
  return (
    <div className="zs-load">
      <strong>
        {item.loadCurrent} / {item.loadMax} занято
      </strong>
      <progress max={100} value={percentage(item)} />
    </div>
  );
}

export function ZavkaSupervisorsPage() {
  const location = useLocation();
  const [items, setItems] = useState<DepartmentSupervisor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [student, setStudent] = useState<DepartmentStudent | null>(null);
  const [editing, setEditing] = useState(false);
  const [limit, setLimit] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [drawerAll, setDrawerAll] = useState(false);
  const [allTopics, setAllTopics] = useState(false);
  useEffect(() => {
    fetchSupervisors()
      .then((data) => {
        setItems(data);
        const target = location.state as {
          reportSupervisorId?: number;
          reportStudentId?: number;
        } | null;
        const owner = data.find((s) => s.id === target?.reportSupervisorId);
        if (owner) {
          setSelected(owner.id);
          setStudent(
            owner.students.find((s) => s.id === target?.reportStudentId) ??
              null,
          );
        }
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  const current = items.find((item) => item.id === selected);
  const sorted = [...items].sort((a, b) =>
    sort === "load"
      ? percentage(b) - percentage(a)
      : a.name.localeCompare(b.name, "ru"),
  );
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const close = () => {
    if (saving) return;
    setSelected(null);
    setStudent(null);
    setEditing(false);
    setSaveError("");
  };
  const open = (id: number, entry?: DepartmentStudent) => {
    setSelected(id);
    setStudent(entry ?? null);
    setEditing(false);
    setSaveError("");
    setDrawerAll(false);
    setAllTopics(false);
  };
  async function save() {
    if (
      !current ||
      saving ||
      !Number.isInteger(limit) ||
      limit < current.loadCurrent ||
      limit > current.limitMax
    )
      return;
    setSaving(true);
    setSaveError("");
    try {
      const updated = await updateSupervisorLimit(current.id, limit);
      setItems((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditing(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="zd zs">
      <header className="zd-heading">
        <h1>Руководители и студенты</h1>
        <p>Научные руководители и закреплённые за ними студенты</p>
      </header>
      <div className="zd-panel">
        <div className="zd-toolbar zs-sort">
          <label>
            Сортировка:{" "}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
                setExpanded(null);
                setShowAll(false);
              }}
            >
              <option value="name">По фамилии</option>
              <option value="load">По нагрузке</option>
            </select>
          </label>
        </div>
        {loading ? (
          <p className="zd-empty">Загрузка...</p>
        ) : error ? (
          <p role="alert" className="zd-empty">
            {error}
          </p>
        ) : !items.length ? (
          <p className="zd-empty">Нет руководителей</p>
        ) : (
          <div className="zd-table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Руководитель",
                    "Нагрузка",
                    "Свободные места",
                    "Статус",
                    "Студенты",
                    "Действия",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted
                  .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                  .map((item) => (
                    <Fragment key={item.id}>
                      <tr>
                        <td>
                          <button
                            className="zs-link"
                            onClick={() => open(item.id)}
                          >
                            {shortName(item.name)}
                          </button>
                        </td>
                        <td>
                          <Load item={item} />
                        </td>
                        <td>
                          {Math.max(0, item.loadMax - item.loadCurrent)} мест
                        </td>
                        <td>
                          <span
                            className={`zd-status ${percentage(item) >= 80 ? "pending" : "approved"}`}
                          >
                            {percentage(item) >= 100
                              ? "Полная нагрузка"
                              : percentage(item) >= 80
                                ? "Почти заполнено"
                                : "Есть свободные места"}
                          </span>
                        </td>
                        <td>{item.loadCurrent}</td>
                        <td>
                          <button
                            className="zd-icon-button"
                            aria-label="Список студентов"
                            aria-expanded={expanded === item.id}
                            onClick={() => {
                              setExpanded(
                                expanded === item.id ? null : item.id,
                              );
                              setShowAll(false);
                            }}
                          >
                            {expanded === item.id ? (
                              <ChevronUp size={18} />
                            ) : (
                              <ChevronDown size={18} />
                            )}
                          </button>
                        </td>
                      </tr>
                      {expanded === item.id && (
                        <tr className="zs-expanded-row">
                          <td colSpan={6}>
                            <div className="zs-nested">
                              <div className="zs-student-row zs-label">
                                <span>Студент</span>
                                <span>Группа</span>
                                <span>Тема ВКР</span>
                              </div>
                              {(showAll
                                ? item.students
                                : item.students.slice(0, 3)
                              ).map((entry) => (
                                <div className="zs-student-row" key={entry.id}>
                                  <button
                                    className="zs-link"
                                    onClick={() => open(item.id, entry)}
                                  >
                                    {shortName(entry.name)}
                                  </button>
                                  <span>{entry.group}</span>
                                  <ExpandableTopic title={entry.topic} />
                                </div>
                              ))}
                              {!item.students.length && (
                                <p className="zd-empty">
                                  Нет закреплённых студентов
                                </p>
                              )}
                              <div className="zs-footer">
                                {item.students.length > 3 && (
                                  <button
                                    className="zd-expand"
                                    onClick={() => setShowAll(!showAll)}
                                  >
                                    {showAll
                                      ? "Показать меньше"
                                      : "Показать всех"}
                                  </button>
                                )}
                                <button
                                  className="zs-collapse"
                                  onClick={() => setExpanded(null)}
                                >
                                  Свернуть <ChevronUp size={14} />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="zs-footer">
          <span>
            Показано {items.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(page * PAGE_SIZE, items.length)} из {items.length}
          </span>
          <div className="zs-pages">
            <button
              className="zd-icon-button"
              disabled={page === 1}
              onClick={() => {
                setPage(page - 1);
                setExpanded(null);
              }}
              aria-label="Назад"
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                className={`zd-icon-button ${page === i + 1 ? "zs-active" : ""}`}
                onClick={() => {
                  setPage(i + 1);
                  setExpanded(null);
                }}
              >
                {i + 1}
              </button>
            ))}
            <button
              className="zd-icon-button"
              disabled={page === pages}
              onClick={() => {
                setPage(page + 1);
                setExpanded(null);
              }}
              aria-label="Далее"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
      {current && (
        <div className="zd-overlay" onClick={close}>
          <aside
            className="zd-drawer zs-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={
              editing ? "Изменение лимита" : (student?.name ?? current.name)
            }
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !saving) close();
            }}
          >
            <header className="zd-toolbar">
              <div>
                {student && (
                  <small className="zs-eyebrow">Карточка студента</small>
                )}
                <h2>
                  {editing
                    ? "Изменение лимита"
                    : (student?.name ?? current.name)}
                </h2>
                {!student && (
                  <p className={editing ? "zs-edit-name" : "zd-muted"}>
                    {editing ? current.name : "Научный руководитель"}
                  </p>
                )}
              </div>
              <button
                autoFocus
                className="zd-icon-button"
                aria-label="Закрыть"
                onClick={close}
              >
                <X size={20} />
              </button>
            </header>
            <div className="zs-body">
              {student ? (
                <>
                  <div className="zs-card zs-student-info">
                    <small>Группа</small>
                    <strong>{student.group}</strong>
                    <small>Тема</small>
                    <span className="zd-name">{student.topic}</span>
                    <small>Научный руководитель</small>
                    <button
                      className="zs-link"
                      onClick={() => setStudent(null)}
                    >
                      {current.name}
                    </button>
                    <small>Статус</small>
                    <span className="zd-muted">Нет данных</span>
                    <small>Текущий этап</small>
                    <strong>{student.stage}</strong>
                  </div>
                  <div className="zs-card">
                    <h3>Выполнение этапов ВКР</h3>
                    {current.stages.includes(student.stage) ? (
                      <>
                        <div className="zs-segments" aria-label="Этапы ВКР">
                          {current.stages.map((stage, i) => (
                            <span
                              key={stage}
                              className={
                                stage === student.stage
                                  ? "current"
                                  : current.stages.indexOf(student.stage) > i
                                    ? "done"
                                    : ""
                              }
                            />
                          ))}
                        </div>
                        <div className="zs-legend">
                          <span>● Выполнено</span>
                          <span>● Текущий</span>
                          <span>● Ожидается</span>
                        </div>
                        <p>
                          Текущий этап:{" "}
                          <strong className="zd-name">{student.stage}</strong>
                        </p>
                        <p className="zd-muted">{`${current.stages.indexOf(student.stage)} из ${current.stages.length} этапов завершено`}</p>
                        {current.stages.map((stage, i) => (
                          <div
                            key={stage}
                            className={`zs-stage ${stage === student.stage ? "zd-name" : current.stages.indexOf(student.stage) > i ? "zd-positive" : "zd-muted"}`}
                          >
                            <span>
                              {i + 1}. {stage}
                            </span>
                            {stage === student.stage
                              ? "●"
                              : current.stages.indexOf(student.stage) > i
                                ? "✓"
                                : ""}
                          </div>
                        ))}
                      </>
                    ) : (
                      <>
                        <progress
                          max={100}
                          value={student.progress}
                          aria-label="Общий прогресс ВКР"
                        />
                        <p>{student.progress}% выполнено</p>
                        <p className="zd-muted">
                          Точный этап и статусы отдельных этапов не
                          предоставлены.
                        </p>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="zs-card zs-load-card">
                    <small>{editing ? "Текущая нагрузка" : "Нагрузка"}</small>
                    {editing && (
                      <div className="zs-metrics">
                        <div>
                          <small>Текущий лимит</small>
                          <strong>{current.loadMax}</strong>
                        </div>
                        <div>
                          <small>Занято мест</small>
                          <strong>{current.loadCurrent}</strong>
                        </div>
                        <div>
                          <small>Свободных мест</small>
                          <strong className="zd-positive">
                            {Math.max(0, current.loadMax - current.loadCurrent)}
                          </strong>
                        </div>
                      </div>
                    )}
                    {!editing && (
                      <>
                        <strong className="zs-load-total">
                          {current.loadCurrent} / {current.loadMax} занято
                        </strong>
                        <strong className="zd-positive">
                          {Math.max(0, current.loadMax - current.loadCurrent)}{" "}
                          свободных мест
                        </strong>
                      </>
                    )}
                    <progress max={100} value={percentage(current)} />
                    <span className="zd-muted">
                      {percentage(current)}% загружено
                    </span>
                  </div>
                  {editing ? (
                    <>
                      <h3>Новый лимит студентов</h3>
                      <div className="zs-limit-line">
                        <strong className="zs-limit">{limit}</strong>
                        <span className="zd-muted">
                          текущий лимит {current.loadMax}
                        </span>
                      </div>
                      <input
                        aria-label="Новый лимит"
                        type="range"
                        disabled={saving}
                        min={current.loadCurrent}
                        max={current.limitMax}
                        value={limit}
                        onChange={(e) => setLimit(Number(e.target.value))}
                      />
                      <div className="zs-footer">
                        <span>{current.loadCurrent}</span>
                        <span>{current.limitMax}</span>
                      </div>
                      <div className="zs-step">
                        <button
                          disabled={saving || limit <= current.loadCurrent}
                          onClick={() => setLimit(limit - 1)}
                        >
                          −
                        </button>
                        <strong>{limit}</strong>
                        <button
                          disabled={saving || limit >= current.limitMax}
                          onClick={() => setLimit(limit + 1)}
                        >
                          +
                        </button>
                      </div>
                      <h3>Как изменится нагрузка</h3>
                      <div className="zs-card zs-summary">
                        <div>
                          Новый лимит <strong>{limit}</strong>
                        </div>
                        <div>
                          Занято мест <strong>{current.loadCurrent}</strong>
                        </div>
                        <div>
                          Останется свободных мест{" "}
                          <strong className="zd-positive">
                            {limit - current.loadCurrent}
                          </strong>
                        </div>
                      </div>
                      {saveError && <p role="alert">{saveError}</p>}
                      <div className="zs-actions">
                        <button
                          className="zs-primary"
                          disabled={saving || limit === current.loadMax}
                          onClick={save}
                        >
                          Сохранить
                        </button>
                        <button
                          disabled={saving}
                          onClick={() => setEditing(false)}
                        >
                          Отмена
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        className="zs-primary"
                        onClick={() => {
                          setLimit(current.loadMax);
                          setEditing(true);
                        }}
                      >
                        Изменить лимит
                      </button>
                      <h3>Закреплённые студенты</h3>
                      <div className="zs-card zs-compact-list">
                        {(drawerAll
                          ? current.students
                          : current.students.slice(0, 3)
                        ).map((entry) => (
                          <div key={entry.id} className="zs-student-row">
                            <button
                              className="zs-link"
                              onClick={() => setStudent(entry)}
                            >
                              {shortName(entry.name)}
                            </button>
                            <span>{entry.group}</span>
                            <span className="zd-truncate" title={entry.topic}>
                              {entry.topic}
                            </span>
                          </div>
                        ))}
                        {!current.students.length && (
                          <span>Нет закреплённых студентов</span>
                        )}
                      </div>
                      {current.students.length > 3 && (
                        <button
                          className="zd-expand"
                          onClick={() => setDrawerAll(!drawerAll)}
                        >
                          {drawerAll ? "Свернуть" : "Показать всех"}
                        </button>
                      )}
                      <h3>Темы руководителя</h3>
                      {(allTopics
                        ? current.topics
                        : current.topics.slice(0, 2)
                      ).map((topic) => (
                        <div className="zs-card" key={topic.id}>
                          <strong className="zd-name">{topic.title}</strong>
                          <span className="zd-muted">
                            {topic.students.length
                              ? topic.students
                                  .map((entry) => shortName(entry.name))
                                  .join(", ")
                              : "Нет закреплённых студентов"}
                          </span>
                        </div>
                      ))}
                      {!current.topics.length && (
                        <p className="zd-muted">Нет тем</p>
                      )}
                      {current.topics.length > 2 && (
                        <button
                          className="zd-expand"
                          onClick={() => setAllTopics(!allTopics)}
                        >
                          {allTopics ? "Свернуть" : "Показать все"}
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
