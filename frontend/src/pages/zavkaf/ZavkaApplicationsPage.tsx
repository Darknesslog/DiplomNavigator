import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  RotateCcw,
  Search,
  X,
  Check,
  Circle,
  BarChart3,
  AlertCircle,
} from "lucide-react";
import type { DepartmentApplication } from "../../entities/department/dashboard";
import {
  fetchDepartmentApplications,
  decideDepartmentApplication,
} from "../../shared/api/departmentApplications";
import { ExpandableTopic } from "./ExpandableTopic";
import "./ZavkaDashboardPage.css";
import "./ZavkaApplicationsPage.css";

const labels = {
  pending: "На рассмотрении",
  approved: "Одобрена",
  rejected: "Отклонена",
  withdrawn: "Отозвана",
  expired: "Истекла",
};
const pageSize = 5;
const shortName = (name?: string) => {
  const [last, ...rest] = (name ?? "").trim().split(/\s+/);
  return last ? [last, ...rest.map((part) => `${part[0]}.`)].join(" ") : "—";
};
function Status({ status }: { status: DepartmentApplication["status"] }) {
  const Icon =
    status === "approved" ? Check : status === "rejected" ? X : Circle;
  return (
    <span className={`zd-status ${status}`}>
      <Icon size={12} fill={status === "pending" ? "currentColor" : "none"} />
      {labels[status]}
    </span>
  );
}
const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("ru-RU");

export function ZavkaApplicationsPage() {
  const [items, setItems] = useState<DepartmentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DepartmentApplication | null>(null);
  const [decision, setDecision] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchDepartmentApplications()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Ошибка загрузки",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const drawerRef = useRef<HTMLElement>(null);
  const confirmRef = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const isOpen = selected !== null;
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      opener.current?.focus();
    };
  }, [isOpen]);
  useEffect(() => {
    if (isOpen) (confirm ? confirmRef.current : drawerRef.current)?.focus();
  }, [isOpen, confirm, decision]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const root = confirm ? confirmRef.current : drawerRef.current;
        if (!root) return;
        const controls = Array.from(
          root.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [href]",
          ),
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (!first || !last) {
          event.preventDefault();
          return;
        }
        if (
          !controls.includes(document.activeElement as HTMLElement) ||
          (event.shiftKey
            ? document.activeElement === first
            : document.activeElement === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
        return;
      }
      if (event.key !== "Escape" || busy) return;
      if (confirm) setConfirm(false);
      else setSelected(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [confirm, busy]);

  const filtered = items
    .filter((item) => {
      const date = item.created_at.slice(0, 10);
      return (
        (!group || item.student_group === group) &&
        (!status || item.status === status) &&
        (!from || date >= from) &&
        (!to || date <= to) &&
        `${item.student_name ?? ""} ${shortName(item.student_name)} ${item.topic_title ?? ""}`
          .toLocaleLowerCase("ru")
          .includes(search.trim().toLocaleLowerCase("ru"))
      );
    })
    .sort((a, b) =>
      sort === "name"
        ? (a.student_name ?? "").localeCompare(b.student_name ?? "", "ru")
        : (sort === "new" ? -1 : 1) *
          (Date.parse(a.created_at) - Date.parse(b.created_at)),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const offset = (current - 1) * pageSize;
  const reset = () => {
    setSearch("");
    setGroup("");
    setStatus("");
    setFrom("");
    setTo("");
    setSort("new");
    setPage(1);
  };
  const open = (item: DepartmentApplication) => {
    opener.current = document.activeElement as HTMLElement;
    setSelected(item);
    setDecision(false);
    setConfirm(false);
    setComment(item.decision_comment ?? "");
    setDecisionError("");
  };
  const submit = async (action: "approve" | "reject") => {
    if (!selected || selected.status !== "pending" || busy) return;
    if (action === "reject" && !comment.trim()) {
      setDecisionError("Укажите причину отказа");
      return;
    }
    setBusy(true);
    setDecisionError("");
    try {
      const updated = await decideDepartmentApplication(
        selected.id,
        action,
        comment.trim(),
      );
      setItems((previous) =>
        previous.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ),
      );
      setSelected({ ...selected, ...updated });
      setDecision(false);
      setConfirm(false);
    } catch (reason) {
      setDecisionError(
        reason instanceof Error
          ? reason.message
          : "Не удалось сохранить решение",
      );
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  const load = selected?.current_load;
  const limit = selected?.max_students;
  const percent =
    load != null && limit != null
      ? limit > 0
        ? Math.round((load / limit) * 100)
        : 0
      : undefined;
  const free =
    load != null && limit != null ? Math.max(0, limit - load) : undefined;

  return (
    <section className="zd za">
      <header className="zd-heading">
        <h1>Заявки</h1>
        <p>Заявки студентов на закрепление тем</p>
      </header>
      <div className="za-filters">
        <label>
          Поиск
          <span className="za-search">
            <Search size={18} />
            <input
              value={search}
              placeholder="Например, Иванов И. И., название темы"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </span>
        </label>
        <label>
          Группа
          <select
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все</option>
            {[
              ...new Set(
                items.flatMap((item) =>
                  item.student_group ? [item.student_group] : [],
                ),
              ),
            ]
              .sort()
              .map((value) => (
                <option key={value}>{value}</option>
              ))}
          </select>
        </label>
        <label>
          Статус
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Все</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Дата подачи
          <span className="za-dates">
            <input
              aria-label="Дата с"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
            <input
              aria-label="Дата по"
              type="date"
              min={from || undefined}
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </span>
        </label>
        <button className="za-primary" onClick={reset}>
          <RotateCcw size={16} /> Сбросить фильтры
        </button>
      </div>
      {loading ? (
        <p role="status">Загрузка...</p>
      ) : error ? (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setLoading(true);
              setAttempt(attempt + 1);
            }}
          >
            Повторить
          </button>
        </p>
      ) : (
        <section className="zd-panel">
          <div className="zd-toolbar za-sort">
            <label>
              Сортировка:{" "}
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="new">Сначала новые</option>
                <option value="old">Сначала старые</option>
                <option value="name">По фамилии</option>
              </select>
            </label>
          </div>
          <div className="zd-table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Студент",
                    "Группа",
                    "Тема",
                    "Научный руководитель",
                    "Дата подачи",
                    "Статус",
                    "Действия",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.slice(offset, offset + pageSize).map((item) => (
                  <tr key={item.id}>
                    <td className="zd-name">{shortName(item.student_name)}</td>
                    <td>{item.student_group ?? "—"}</td>
                    <td>
                      <ExpandableTopic title={item.topic_title} />
                    </td>
                    <td className="zd-name">
                      {shortName(item.supervisor_name)}
                    </td>
                    <td className="zd-muted">{formatDate(item.created_at)}</td>
                    <td>
                      <Status status={item.status} />
                    </td>
                    <td>
                      <button
                        className="zd-icon-button"
                        title="Открыть заявку"
                        aria-label="Открыть заявку"
                        onClick={() => open(item)}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && <p className="zd-empty">Нет заявок</p>}
          <footer className="za-pagination">
            <span>
              Показано {filtered.length ? offset + 1 : 0}–
              {Math.min(offset + pageSize, filtered.length)} из{" "}
              {filtered.length}
            </span>
            <div>
              <button
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                Назад
              </button>
              <strong>
                Страница {current} из {pages}
              </strong>
              <button
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                Далее
              </button>
            </div>
          </footer>
        </section>
      )}
      {selected && (
        <div
          className="zd-overlay"
          onClick={() => {
            if (!busy) setSelected(null);
          }}
        >
          <aside
            ref={drawerRef}
            tabIndex={-1}
            inert={confirm}
            className="zd-drawer za-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={decision ? "Решение по заявке" : "Детали заявки"}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="zd-toolbar">
              <h2>{decision ? "Решение по заявке" : "Детали заявки"}</h2>
              <button
                className="zd-icon-button"
                disabled={busy}
                onClick={() => setSelected(null)}
                aria-label="Закрыть"
              >
                <X size={20} />
              </button>
            </header>
            <div className="zd-details za-details">
              {!decision && selected.status === "pending" && (
                <button
                  className="za-primary za-wide"
                  onClick={() => setDecision(true)}
                >
                  Перейти к решению
                </button>
              )}
              {!decision && (
                <button
                  className="za-back za-wide"
                  onClick={() => setSelected(null)}
                >
                  Назад к заявкам
                </button>
              )}
              <div>
                <small>Студент</small>
                <strong className="zd-name">
                  {selected.student_name ?? "—"}
                </strong>
              </div>
              <div>
                <small>Группа</small>
                <strong>{selected.student_group ?? "—"}</strong>
              </div>
              <div className="za-wide">
                <small>Тема ВКР</small>
                <strong className="zd-name">
                  {selected.topic_title ?? "—"}
                </strong>
              </div>
              <div className="za-wide">
                <small>Научный руководитель</small>
                <strong className="zd-name">
                  {selected.supervisor_name ?? "—"}
                </strong>
              </div>
              <div className="za-wide">
                <span className="za-load-label">
                  <BarChart3 size={17} /> Загрузка научного руководителя
                </span>
                <strong>
                  {load != null && limit != null
                    ? `${load} из ${limit} мест занято`
                    : "Нет данных"}
                </strong>
                {percent !== undefined && (
                  <>
                    <progress
                      aria-label="Загрузка руководителя"
                      max={100}
                      value={Math.min(100, percent)}
                    />
                    <span className="za-load-caption">
                      {percent}% загружено
                    </span>
                  </>
                )}
              </div>
              <div>
                <small>Свободные места</small>
                <strong className="zd-positive">
                  {free === undefined
                    ? "—"
                    : free % 10 === 1 && free % 100 !== 11
                      ? `${free} место свободно`
                      : `${free} ${free % 10 >= 2 && free % 10 <= 4 && !(free % 100 >= 12 && free % 100 <= 14) ? "места" : "мест"} свободно`}
                </strong>
              </div>
              <div>
                <small>Дата заявки</small>
                <strong>{formatDate(selected.created_at)}</strong>
              </div>
              <div className="za-wide">
                <small>Статус заявки</small>
                <Status status={selected.status} />
              </div>
              {decision && (
                <label className="za-wide">
                  Комментарий к решению
                  <textarea
                    disabled={busy}
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      setDecisionError("");
                    }}
                    placeholder="Укажите причину при отказе"
                  />
                </label>
              )}
              {!decision && selected.decision_comment && (
                <div className="za-wide">
                  <small>Комментарий к решению</small>
                  {selected.decision_comment}
                </div>
              )}
              {decisionError && (
                <p className="za-wide" role="alert">
                  {decisionError}
                </p>
              )}
            </div>
            {decision && (
              <footer className="za-actions">
                <button
                  className="za-primary"
                  disabled={busy}
                  onClick={() => void submit("approve")}
                >
                  Подтвердить
                </button>
                <button
                  className="za-danger"
                  disabled={busy}
                  onClick={() => {
                    if (!comment.trim()) {
                      setDecisionError("Укажите причину отказа");
                      return;
                    }
                    setDecisionError("");
                    setConfirm(true);
                  }}
                >
                  Отклонить
                </button>
              </footer>
            )}
          </aside>
          {confirm && (
            <div
              className="za-confirm-overlay"
              onClick={(e) => e.stopPropagation()}
            >
              <section
                ref={confirmRef}
                tabIndex={-1}
                className="za-confirm"
                role="alertdialog"
                aria-modal="true"
                aria-label="Отклонение заявки"
              >
                <div className="za-warning">
                  <AlertCircle size={30} />
                </div>
                <h2>Отклонение заявки</h2>
                <p>Вы уверены, что хотите отклонить заявку?</p>
                <footer className="za-actions">
                  <button
                    className="za-back"
                    disabled={busy}
                    onClick={() => setConfirm(false)}
                  >
                    Нет, вернуться
                  </button>
                  <button
                    className="za-danger"
                    disabled={busy}
                    onClick={() => void submit("reject")}
                  >
                    Да, отклонить
                  </button>
                </footer>
              </section>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
