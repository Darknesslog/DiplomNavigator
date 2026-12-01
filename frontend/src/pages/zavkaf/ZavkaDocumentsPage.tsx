import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileCheck,
  RotateCcw,
  Search,
} from "lucide-react";
import { fetchSupervisors } from "../../shared/api/supervisors";
import {
  fetchDepartmentTopics,
  fetchDepartmentTopicDirectories,
} from "../../shared/api/departmentTopics";
import { fetchDepartmentApplications } from "../../shared/api/departmentApplications";
import { useMocks } from "../../shared/api/mockMode";
import {
  buildDocumentRows,
  documentKinds,
  eligibility,
  statusLabels,
  type DocumentKind,
  type DocumentRow,
} from "../../features/department-documents/model";
import { downloadMockDocument } from "../../features/department-documents/downloadMock";
import { ExpandableTopic } from "./ExpandableTopic";
import "./ZavkaDashboardPage.css";
import "./ZavkaReportsPage.css";
import "./ZavkaDocumentsPage.css";
const PAGE_SIZE = 10;
export function ZavkaDocumentsPage() {
  const [rows, setRows] = useState<DocumentRow[] | null>(null),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<DocumentKind>("assignment"),
    [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState(""),
    [group, setGroup] = useState(""),
    [owner, setOwner] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState("asc"),
    [page, setPage] = useState(1),
    [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSupervisors(),
      fetchDepartmentTopics(),
      fetchDepartmentTopicDirectories(),
      fetchDepartmentApplications(),
    ])
      .then(([s, t, d, a]) => {
        if (active) setRows(buildDocumentRows(s, t, d, a));
      })
      .catch((e: unknown) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "Не удалось загрузить студентов",
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const groups = [
    ...new Set((rows ?? []).map((r) => r.group).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "ru"));
  const owners = [
    ...new Map(
      (rows ?? []).flatMap((r) =>
        r.supervisorId !== undefined && r.supervisor
          ? [[String(r.supervisorId), r.supervisor] as const]
          : [],
      ),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], "ru"));
  const filtered = (rows ?? [])
    .filter(
      (r) =>
        r.name
          .toLocaleLowerCase("ru")
          .includes(search.trim().toLocaleLowerCase("ru")) &&
        (!group || r.group === group) &&
        (!owner || String(r.supervisorId) === owner) &&
        (!status || r.status === status),
    )
    .sort(
      (a, b) => a.name.localeCompare(b.name, "ru") * (sort === "desc" ? -1 : 1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const eligible = visible.filter((r) => !eligibility(r, kind));
  const all = eligible.length > 0 && eligible.every((r) => selected.has(r.id));
  const some = eligible.some((r) => selected.has(r.id));
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (master.current) master.current.indeterminate = some && !all;
  }, [some, all]);
  const chosen = (rows ?? []).filter(
    (r) => selected.has(r.id) && !eligibility(r, kind),
  );
  const toggle = (ids: number[], checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
      return next;
    });
    setDownloadError("");
  };
  const reset = () => {
    setSearch("");
    setGroup("");
    setOwner("");
    setStatus("");
    setSort("asc");
    setPage(1);
  };
  const select = (
    label: string,
    value: string,
    options: readonly (readonly [string, string])[],
    change: (v: string) => void,
  ) => (
    <label>
      {label}
      <select
        value={value}
        onChange={(e) => {
          change(e.target.value);
          setPage(1);
        }}
      >
        <option value="">Все</option>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="zd zr zdoc">
      <header className="zd-heading">
        <h1>Документы</h1>
        <p>Выберите тип документа и студентов для формирования</p>
      </header>
      <h2>Тип документа</h2>
      <div className="zdoc-types" role="group" aria-label="Тип документа">
        {documentKinds.map((t) => {
          const Icon = t.id === "assignment" ? FileText : FileCheck;
          return (
            <button
              key={t.id}
              aria-pressed={kind === t.id}
              onClick={() => {
                if (kind !== t.id) {
                  setKind(t.id);
                  setSelected(new Set());
                  setDownloadError("");
                  setPage(1);
                }
              }}
            >
              <span className="zdoc-type-icon">
                <Icon size={22} />
              </span>
              <span>
                <strong>{t.title}</strong>
                <small>{t.description}</small>
              </span>
              {kind === t.id && (
                <span className="zdoc-check">
                  <Check size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="zdoc-heading">
        <h2>Выбор студентов</h2>
        <span className="zd-status zr-blue">Выбрано: {chosen.length}</span>
      </div>
      {error ? (
        <p role="alert" className="zd-empty">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setAttempt((v) => v + 1);
            }}
          >
            Повторить
          </button>
        </p>
      ) : !rows ? (
        <p className="zd-empty">Загрузка...</p>
      ) : (
        <>
          <div className="zd-panel zr-filters zdoc-filters">
            <label>
              Поиск по студенту
              <span className="zdoc-search">
                <Search size={16} />
                <input
                  value={search}
                  placeholder="Введите ФИО..."
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </span>
            </label>
            {select(
              "Группа",
              group,
              groups.map((g) => [g, g]),
              setGroup,
            )}
            {select("Научный руководитель", owner, owners, setOwner)}
            {select("Статус", status, Object.entries(statusLabels), setStatus)}
            <label>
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
              </select>
            </label>
            <button className="zr-reset" onClick={reset}>
              <RotateCcw size={16} /> Сбросить фильтры
            </button>
          </div>
          <div className="zd-panel">
            <div className="zd-table-scroll">
              <table className="zdoc-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        ref={master}
                        type="checkbox"
                        aria-label="Выбрать доступных студентов на странице"
                        checked={all}
                        disabled={!eligible.length}
                        onChange={(e) =>
                          toggle(
                            eligible.map((r) => r.id),
                            e.target.checked,
                          )
                        }
                      />
                    </th>
                    <th>Студент</th>
                    <th>Группа</th>
                    <th>Тема</th>
                    <th>Научный руководитель</th>
                    <th>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const reason = eligibility(r, kind);
                    return (
                      <tr
                        key={r.id}
                        className={selected.has(r.id) ? "zdoc-selected" : ""}
                      >
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(r.id)}
                            disabled={!!reason}
                            aria-label={`Выбрать ${r.name}${reason ? `: ${reason}` : ""}`}
                            title={reason ?? undefined}
                            onChange={(e) => toggle([r.id], e.target.checked)}
                          />
                        </td>
                        <td>{r.name}</td>
                        <td>{r.group || "—"}</td>
                        <td>
                          <ExpandableTopic title={r.topic} />
                        </td>
                        <td>{r.supervisor || "Не назначен"}</td>
                        <td>
                          <span className={`zd-status ${r.status}`}>
                            {statusLabels[r.status]}
                          </span>
                          {reason && (
                            <small className="zdoc-reason">{reason}</small>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!filtered.length && (
              <p className="zd-empty">Нет студентов по выбранным фильтрам</p>
            )}
            <footer className="zr-footer">
              <span>
                Показано {visible.length} из {filtered.length}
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
          <footer className="zdoc-bottom">
            <div>
              Выбрано студентов: <strong>{chosen.length}</strong>
              {chosen.length > 0 && (
                <button
                  className="zr-link"
                  onClick={() => setSelected(new Set())}
                >
                  Снять выбор
                </button>
              )}
              <small>
                {useMocks
                  ? "Mock-режим: демонстрационный HTML-реестр"
                  : "Формирование официальных документов пока не подключено"}
              </small>
              {downloadError && <small role="alert">{downloadError}</small>}
            </div>
            <button
              className="zr-reset"
              disabled={!chosen.length || !useMocks}
              onClick={() => {
                try {
                  downloadMockDocument(kind, chosen);
                } catch (e) {
                  setDownloadError(
                    e instanceof Error ? e.message : "Ошибка формирования",
                  );
                }
              }}
            >
              <FileText size={17} /> Сформировать документ
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
