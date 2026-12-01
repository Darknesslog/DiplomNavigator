import { useEffect, useState } from "react";
import {
  Users,
  UserRound,
  Link,
  CircleCheck,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import type {
  DepartmentApplication,
  DepartmentDashboard,
} from "../../entities/department/dashboard";
import { fetchDepartmentDashboard } from "../../shared/api/departmentDashboard";
import "./ZavkaDashboardPage.css";
import { ExpandableTopic } from "./ExpandableTopic";
import { useNavigate } from "react-router-dom";
import { APP_ROUTES } from "../../app/routes";

const statusLabels = {
  pending: "На рассмотрении",
  approved: "Одобрена",
  rejected: "Отклонена",
  withdrawn: "Отозвана",
  expired: "Истекла",
};

const dateFormat = new Intl.DateTimeFormat("ru-RU");
const recentLimit = 5;

function ApplicationRow({
  item,
  onOpen,
}: {
  item: DepartmentApplication;
  onOpen: () => void;
}) {
  return (
    <tr>
      <td className="zd-name">{item.student_name ?? "Нет данных"}</td>
      <td>{item.student_group ?? "—"}</td>
      <td className="zd-topic">
        <ExpandableTopic title={item.topic_title} />
      </td>
      <td className="zd-name">{item.supervisor_name ?? "—"}</td>
      <td className="zd-muted">
        {dateFormat.format(new Date(item.created_at))}
      </td>
      <td>
        <span className={`zd-status ${item.status}`}>
          {statusLabels[item.status]}
        </span>
      </td>
      <td>
        <button
          className="zd-icon-button"
          onClick={onOpen}
          aria-label="Открыть заявку"
        >
          <ChevronRight size={18} />
        </button>
      </td>
    </tr>
  );
}

export function ZavkaDashboardPage() {
  const [data, setData] = useState<DepartmentDashboard | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState("new");
  const navigate = useNavigate();
  const [selected, setSelected] = useState<DepartmentApplication | null>(null);

  useEffect(() => {
    let active = true;
    fetchDepartmentDashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить данные",
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected]);

  const cards = data
    ? [
        { label: "Студенты", value: data.students_count, Icon: Users },
        {
          label: "Научные руководители",
          value: data.supervisors_count,
          Icon: UserRound,
        },
        {
          label: "Активные закрепления",
          value: data.active_assignments,
          change: data.active_assignments_change,
          Icon: Link,
        },
        {
          label: "Допущены к защите",
          value: data.admitted_to_defense,
          change: data.admitted_to_defense_change,
          Icon: CircleCheck,
        },
      ]
    : [];
  const applications = [...(data?.recent_applications ?? [])].sort((a, b) =>
    sort === "name"
      ? (a.student_name ?? "").localeCompare(b.student_name ?? "", "ru")
      : (sort === "new" ? -1 : 1) *
        (Date.parse(a.created_at) - Date.parse(b.created_at)),
  );

  return (
    <section className="zd">
      <header className="zd-heading">
        <h1>Главная</h1>
        <p>Общая сводка по кафедре</p>
      </header>
      {error ? (
        <div role="alert" className="zd-panel">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            Повторить
          </button>
        </div>
      ) : !data ? (
        <p role="status">Загрузка...</p>
      ) : (
        <>
          <div className="zd-stats">
            {cards.map(({ label, value, change, Icon }) => (
              <article className="zd-card" key={label}>
                <div className="zd-card-label">
                  <span className="zd-card-icon">
                    <Icon size={20} />
                  </span>
                  {label}
                </div>
                <strong>
                  {value ?? "—"}{" "}
                  {change !== undefined && change !== 0 && (
                    <span
                      className={change > 0 ? "zd-positive" : "zd-negative"}
                    >
                      {change > 0 ? "+" : ""}
                      {change}
                    </span>
                  )}
                </strong>
              </article>
            ))}
          </div>
          <section className="zd-panel">
            <div className="zd-toolbar">
              <h2>Последние заявки</h2>
              <label>
                Сортировка:{" "}
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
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
                  {applications.slice(0, recentLimit).map((item) => (
                    <ApplicationRow
                      key={item.id}
                      item={item}
                      onOpen={() => setSelected(item)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            {!applications.length && (
              <p className="zd-empty">
                {data.recent_applications
                  ? "Нет заявок"
                  : "Данные о заявках недоступны"}
              </p>
            )}
            {applications.length > 0 && (
              <button
                className="zd-all"
                onClick={() => navigate(APP_ROUTES.zavkaf.applications)}
              >
                Все заявки <ArrowRight size={18} />
              </button>
            )}
          </section>
        </>
      )}
      {selected && (
        <div className="zd-overlay" onClick={() => setSelected(null)}>
          <aside
            className="zd-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Детали заявки"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="zd-toolbar">
              <h2>Детали заявки</h2>
              <button
                autoFocus
                className="zd-icon-button"
                onClick={() => setSelected(null)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>
            <div className="zd-details">
              {[
                ["Студент", selected.student_name],
                ["Группа", selected.student_group],
                ["Тема ВКР", selected.topic_title],
                ["Научный руководитель", selected.supervisor_name],
                [
                  "Дата заявки",
                  dateFormat.format(new Date(selected.created_at)),
                ],
                ["Статус заявки", statusLabels[selected.status]],
              ].map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value ?? "—"}</strong>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
