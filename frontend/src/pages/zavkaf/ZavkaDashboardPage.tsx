import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Link2,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { fetchZavkaStats } from '../../shared/api/stats';
import type { ZavkaStats } from '../../shared/mocks/stats';
import './ZavkaDashboardPage.css';

export type ZavkaApplicationStatus =
  | 'approved'
  | 'rework'
  | 'pending'
  | 'rejected'
  | 'no_data';

export interface ZavkaRecentApplication {
  id: number;
  studentId: number;
  studentName: string;
  group: string;
  direction: string;
  supervisorId: number | null;
  supervisorName: string | null;
  topicTitle: string;
  status: ZavkaApplicationStatus;
  createdAt: string;
}

export type DepartmentActivityType =
  | 'approved'
  | 'assigned'
  | 'rejected'
  | 'rework';

export interface DepartmentActivityItem {
  id: number;
  title: string;
  timestamp: string;
  metaLabel: string;
  metaValue: string;
  type: DepartmentActivityType;
}

export interface ZavkaDashboardPageProps {
  onNavigate?: (page: string) => void;
  onOpenUserProfile?: (user: {
    id: number;
    role: 'student' | 'nauchruk';
    name: string;
  }) => void;
}

const DELTA_STORAGE_KEY = 'diplom-navigator:zavkaf-stats-snapshot:v1';
const PAGE_SIZE = 5;

const INITIAL_APPLICATIONS: ZavkaRecentApplication[] = [
  {
    id: 101,
    studentId: 11,
    studentName: 'Иванова А. И.',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    supervisorId: 21,
    supervisorName: 'Петрова И. В.',
    topicTitle:
      'Разработка системы рекомендаций учебных материалов и индивидуальных траекторий освоения дисциплин на основе анализа успеваемости студентов',
    status: 'approved',
    createdAt: '2026-12-13T10:45:00',
  },
  {
    id: 102,
    studentId: 12,
    studentName: 'Козлов Д. Э.',
    group: 'ИС-22-1',
    direction: '09.03.02',
    supervisorId: 22,
    supervisorName: 'Смирнова О. Г.',
    topicTitle:
      'Проектирование сервиса для автоматизации учёта нагрузки преподавателей, согласования тем ВКР и формирования отчётности кафедры',
    status: 'rework',
    createdAt: '2026-12-12T16:20:00',
  },
  {
    id: 103,
    studentId: 13,
    studentName: 'Орлова М. С.',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    supervisorId: 23,
    supervisorName: 'Иванов С. С.',
    topicTitle:
      'Разработка веб-интерфейса для мониторинга этапов подготовки выпускных квалификационных работ и контроля дедлайнов в реальном времени',
    status: 'pending',
    createdAt: '2026-12-12T14:10:00',
  },
  {
    id: 104,
    studentId: 14,
    studentName: 'Смирнова А. М.',
    group: 'ИС-22-1',
    direction: '09.03.02',
    supervisorId: 24,
    supervisorName: 'Соколов П. Г.',
    topicTitle:
      'Анализ уязвимостей и разработка защищённого модуля обмена файлами для корпоративных веб-приложений с разграничением прав доступа',
    status: 'rejected',
    createdAt: '2026-05-24T11:30:00',
  },
  {
    id: 105,
    studentId: 15,
    studentName: 'Фёдоров И. К.',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    supervisorId: null,
    supervisorName: null,
    topicTitle: 'Нет данных',
    status: 'no_data',
    createdAt: '2026-05-20T09:00:00',
  },
  {
    id: 106,
    studentId: 16,
    studentName: 'Волкова Е. П.',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    supervisorId: 21,
    supervisorName: 'Петрова И. В.',
    topicTitle:
      'Интеллектуальный помощник для подбора научной литературы и проверки структуры разделов выпускной квалификационной работы',
    status: 'approved',
    createdAt: '2026-05-19T15:05:00',
  },
  {
    id: 107,
    studentId: 17,
    studentName: 'Морозов А. Н.',
    group: 'ИС-22-2',
    direction: '09.03.02',
    supervisorId: 22,
    supervisorName: 'Смирнова О. Г.',
    topicTitle:
      'Платформа автоматизированного тестирования микросервисных API с визуализацией метрик отказоустойчивости и задержек',
    status: 'pending',
    createdAt: '2026-05-18T12:40:00',
  },
];

const INITIAL_ACTIVITY: DepartmentActivityItem[] = [
  {
    id: 1,
    title: 'Утверждена тема: Орлова М. С.',
    timestamp: '2026-12-13T10:45:00',
    metaLabel: 'Проверил',
    metaValue: 'Сергей Николаевич',
    type: 'approved',
  },
  {
    id: 2,
    title: 'Назначен руководитель: Козлов Д. Э.',
    timestamp: '2026-12-12T16:20:00',
    metaLabel: 'Руководитель',
    metaValue: 'Смирнова О. Г.',
    type: 'assigned',
  },
  {
    id: 3,
    title: 'Заявка отклонена: Смирнова А. М.',
    timestamp: '2026-05-24T11:30:00',
    metaLabel: 'Причина',
    metaValue: 'Несоответствие теме',
    type: 'rejected',
  },
  {
    id: 4,
    title: 'Отправлена на доработку: Иванова А. И.',
    timestamp: '2026-05-23T09:15:00',
    metaLabel: 'Комментарий',
    metaValue: 'Уточнить методику',
    type: 'rework',
  },
];

const STATUS_META: Record<
  ZavkaApplicationStatus,
  { label: string; className: string }
> = {
  approved: { label: 'Тема утверждена', className: 'zk-status--approved' },
  rework: { label: 'На доработке', className: 'zk-status--rework' },
  pending: { label: 'На согласовании', className: 'zk-status--pending' },
  rejected: { label: 'Отклонена', className: 'zk-status--rejected' },
  no_data: { label: 'Нет данных', className: 'zk-status--nodata' },
};

const ACTIVITY_BADGE_META: Record<
  DepartmentActivityType,
  { label: string; className: string }
> = {
  approved: { label: 'УТВЕРЖДЕНА', className: 'zk-act-badge--approved' },
  assigned: { label: 'НАЗНАЧЕН', className: 'zk-act-badge--assigned' },
  rejected: { label: 'ОТКЛОНЕНА', className: 'zk-act-badge--rejected' },
  rework: { label: 'ДОРАБОТКА', className: 'zk-act-badge--rework' },
};

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatActivityDate(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const timePart = `${hours}:${minutes}`;

  if (isSameCalendarDay(date, now)) {
    return `Сегодня, ${timePart}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameCalendarDay(date, yesterday)) {
    return `Вчера, ${timePart}`;
  }

  const dayAndMonth = date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
  });

  return `${dayAndMonth}, ${timePart}`;
}

function readPreviousStatsSnapshot(): ZavkaStats | null {
  try {
    const raw = localStorage.getItem(DELTA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ZavkaStats>;
    if (
      typeof parsed.totalStudents === 'number' &&
      typeof parsed.totalSupervisors === 'number' &&
      typeof parsed.inProgress === 'number' &&
      typeof parsed.pendingApplications === 'number'
    ) {
      return {
        totalStudents: parsed.totalStudents,
        totalSupervisors: parsed.totalSupervisors,
        inProgress: parsed.inProgress,
        pendingApplications: parsed.pendingApplications,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStatsSnapshot(snapshot: ZavkaStats): void {
  try {
    localStorage.setItem(DELTA_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

function computeDeltas(
  current: ZavkaStats,
  previous: ZavkaStats | null,
): Record<keyof ZavkaStats, number | null> {
  if (!previous) {
    return {
      totalStudents: null,
      totalSupervisors: null,
      inProgress: null,
      pendingApplications: null,
    };
  }

  return {
    totalStudents: current.totalStudents - previous.totalStudents,
    totalSupervisors: current.totalSupervisors - previous.totalSupervisors,
    inProgress: current.inProgress - previous.inProgress,
    pendingApplications: current.pendingApplications - previous.pendingApplications,
  };
}

export const ZavkaDashboardPage: React.FC<ZavkaDashboardPageProps> = ({
  onNavigate,
  onOpenUserProfile,
}) => {
  const [stats, setStats] = useState<ZavkaStats>({
    totalStudents: 400,
    totalSupervisors: 48,
    inProgress: 276,
    pendingApplications: 18,
  });
  const [deltas, setDeltas] = useState<Record<keyof ZavkaStats, number | null>>({
    totalStudents: 5,
    totalSupervisors: -2,
    inProgress: 5,
    pendingApplications: -2,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [applications] = useState<ZavkaRecentApplication[]>(INITIAL_APPLICATIONS);
  const [activities] = useState<DepartmentActivityItem[]>(INITIAL_ACTIVITY);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedDirection, setSelectedDirection] = useState('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'name_asc' | 'name_desc'>('newest');
  const [expandedTopicIds, setExpandedTopicIds] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const applyStatsUpdate = useCallback((nextStats: ZavkaStats) => {
    const previous = readPreviousStatsSnapshot();
    setDeltas(computeDeltas(nextStats, previous));
    setStats(nextStats);
    saveStatsSnapshot(nextStats);
  }, []);

  const loadStatsFromBackend = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const apiStats = await fetchZavkaStats();
      applyStatsUpdate(apiStats);
    } catch {
      // Если бэкенд недоступен на демо-стенде, сохраняем текущие показатели
      // и сравниваем их с предыдущим снимком, если он был изменён.
      const previous = readPreviousStatsSnapshot();
      if (previous) {
        setDeltas(computeDeltas(stats, previous));
      }
      saveStatsSnapshot(stats);
    } finally {
      setIsRefreshing(false);
    }
  }, [applyStatsUpdate, stats]);

  useEffect(() => {
    void loadStatsFromBackend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupOptions = useMemo(() => {
    return Array.from(new Set(applications.map((item) => item.group)));
  }, [applications]);

  const directionOptions = useMemo(() => {
    return Array.from(new Set(applications.map((item) => item.direction)));
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const list = applications.filter((item) => {
      const matchesSearch =
        !normalizedSearch ||
        item.studentName.toLowerCase().includes(normalizedSearch) ||
        (item.supervisorName?.toLowerCase().includes(normalizedSearch) ?? false) ||
        item.topicTitle.toLowerCase().includes(normalizedSearch);

      const matchesGroup =
        selectedGroup === 'all' || item.group === selectedGroup;

      const matchesDirection =
        selectedDirection === 'all' || item.direction === selectedDirection;

      return matchesSearch && matchesGroup && matchesDirection;
    });

    const sorted = [...list];
    if (sortOrder === 'newest') {
      sorted.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else if (sortOrder === 'name_asc') {
      sorted.sort((a, b) => a.studentName.localeCompare(b.studentName, 'ru'));
    } else if (sortOrder === 'name_desc') {
      sorted.sort((a, b) => b.studentName.localeCompare(a.studentName, 'ru'));
    }

    return sorted;
  }, [applications, searchQuery, selectedGroup, selectedDirection, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredApplications.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedApplications = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredApplications.slice(start, start + PAGE_SIZE);
  }, [filteredApplications, safePage]);

  const toggleTopicExpand = (id: number) => {
    setExpandedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedGroup('all');
    setSelectedDirection('all');
    setSortOrder('newest');
    setCurrentPage(1);
  };

  const handleUserLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    payload: { id: number; role: 'student' | 'nauchruk'; name: string },
  ) => {
    if (onOpenUserProfile) {
      e.preventDefault();
      onOpenUserProfile(payload);
    } else if (onNavigate) {
      e.preventDefault();
      onNavigate(payload.role === 'student' ? 'supervisors' : 'supervisors');
    }
  };

  const renderDeltaBadge = (delta: number | null) => {
    if (delta === null || delta === 0) return null;
    const isPositive = delta > 0;
    return (
      <span
        className={`zk-kpi-delta ${isPositive ? 'zk-kpi-delta--up' : 'zk-kpi-delta--down'}`}
      >
        {isPositive ? `+${delta}` : `${delta}`}
      </span>
    );
  };

  const kpiCards: Array<{
    key: keyof ZavkaStats;
    title: string;
    value: number;
    Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  }> = [
    {
      key: 'totalStudents',
      title: 'Студенты',
      value: stats.totalStudents,
      Icon: Users,
    },
    {
      key: 'totalSupervisors',
      title: 'Руководители',
      value: stats.totalSupervisors,
      Icon: UserCheck,
    },
    {
      key: 'inProgress',
      title: 'Утверждённые темы',
      value: stats.inProgress,
      Icon: Link2,
    },
    {
      key: 'pendingApplications',
      title: 'Заявки на рассмотрении',
      value: stats.pendingApplications,
      Icon: FileCheck2,
    },
  ];

  const pageNumbers = useMemo(() => {
    if (totalPages <= 4) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    if (safePage <= 2) {
      return [1, 2, 'ellipsis-end' as const, totalPages];
    }
    if (safePage >= totalPages - 1) {
      return [1, 'ellipsis-start' as const, totalPages - 1, totalPages];
    }
    return [1, safePage, 'ellipsis-end' as const, totalPages];
  }, [safePage, totalPages]);

  const nowDate = useMemo(() => new Date(), []);

  return (
    <div className="zk-dashboard">
      <section className="zk-hero" aria-label="Сводка по кафедре">
        <div className="zk-page-head">
          <div>
            <h1 className="zk-page-title">Главная</h1>
            <p className="zk-page-subtitle">
              Сводка по кафедре и последние заявки студентов
            </p>
          </div>
          <button
            type="button"
            className="zk-refresh-btn"
            onClick={() => void loadStatsFromBackend()}
            disabled={isRefreshing}
          >
            <RotateCcw size={14} />
            <span>{isRefreshing ? 'Обновление...' : 'Обновить сводку'}</span>
          </button>
        </div>

        <div className="zk-kpi-grid">
          {kpiCards.map(({ key, title, value, Icon }) => (
            <article key={key} className="zk-kpi-card">
              <div className="zk-kpi-head">
                <span className="zk-kpi-icon">
                  <Icon size={16} strokeWidth={2} />
                </span>
                <span className="zk-kpi-title">{title}</span>
              </div>
              <div className="zk-kpi-value-row">
                <strong className="zk-kpi-value">{value}</strong>
                {renderDeltaBadge(deltas[key])}
              </div>
            </article>
          ))}
        </div>
      </section>

      <main className="zk-main-sections">
        <section className="zk-card" aria-labelledby="zk-recent-apps-title">
          <div className="zk-card-header">
            <h2 id="zk-recent-apps-title" className="zk-section-title">
              Последние заявки
            </h2>
            <p className="zk-section-subtitle">
              Заявки, поданные студентами кафедры
            </p>
          </div>

          <div className="zk-filters-bar">
            <div className="zk-search-box">
              <Search size={15} className="zk-search-icon" />
              <input
                type="search"
                className="zk-search-input"
                placeholder="Например, Иванова А. И."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            <select
              aria-label="Группа"
              className="zk-select"
              value={selectedGroup}
              onChange={(e) => {
                setSelectedGroup(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">Группа: все</option>
              {groupOptions.map((group) => (
                <option key={group} value={group}>
                  Группа: {group}
                </option>
              ))}
            </select>

            <select
              aria-label="Направление"
              className="zk-select"
              value={selectedDirection}
              onChange={(e) => {
                setSelectedDirection(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">Направление: все</option>
              {directionOptions.map((dir) => (
                <option key={dir} value={dir}>
                  Направление: {dir}
                </option>
              ))}
            </select>

            <select
              aria-label="Сортировка"
              className="zk-select"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(
                  e.target.value as 'newest' | 'name_asc' | 'name_desc',
                );
                setCurrentPage(1);
              }}
            >
              <option value="newest">Сортировка: свежие сверху</option>
              <option value="name_asc">Сортировка: от А до Я</option>
              <option value="name_desc">Сортировка: от Я до А</option>
            </select>

            <button
              type="button"
              className="zk-reset-btn"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Сбросить фильтры</span>
            </button>
          </div>

          <div className="zk-table-wrap">
            <table className="zk-table">
              <thead>
                <tr>
                  <th>ФИО СТУДЕНТА ↑</th>
                  <th>ГРУППА ⇅</th>
                  <th>НАПРАВЛЕНИЕ ⇅</th>
                  <th>РУКОВОДИТЕЛЬ ⇅</th>
                  <th>ТЕМА ВКР ⇅</th>
                  <th>СТАТУС ⇅</th>
                </tr>
              </thead>
              <tbody>
                {paginatedApplications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="zk-empty-row">
                      По заданным фильтрам заявок не найдено
                    </td>
                  </tr>
                ) : (
                  paginatedApplications.map((app) => {
                    const isExpanded = expandedTopicIds.includes(app.id);
                    const hasLongTopic = app.topicTitle.length > 48;
                    const statusInfo = STATUS_META[app.status];
                    const rowActiveClass =
                      app.status === 'pending' ? 'zk-row--active' : '';

                    return (
                      <tr key={app.id} className={rowActiveClass}>
                        <td>
                          <a
                            href={`#student-${app.studentId}`}
                            className="zk-person-link"
                            onClick={(e) =>
                              handleUserLinkClick(e, {
                                id: app.studentId,
                                role: 'student',
                                name: app.studentName,
                              })
                            }
                          >
                            {app.studentName}
                          </a>
                        </td>
                        <td className="zk-muted-cell">{app.group}</td>
                        <td className="zk-muted-cell">{app.direction}</td>
                        <td>
                          {app.supervisorName && app.supervisorId ? (
                            <a
                              href={`#supervisor-${app.supervisorId}`}
                              className="zk-person-link"
                              onClick={(e) =>
                                handleUserLinkClick(e, {
                                  id: app.supervisorId!,
                                  role: 'nauchruk',
                                  name: app.supervisorName!,
                                })
                              }
                            >
                              {app.supervisorName}
                            </a>
                          ) : (
                            <span className="zk-muted-cell">—</span>
                          )}
                        </td>
                        <td className="zk-topic-cell">
                          <div
                            className={`zk-topic-text ${
                              isExpanded ? 'zk-topic-text--expanded' : ''
                            }`}
                          >
                            {app.topicTitle}
                          </div>
                          {hasLongTopic && (
                            <button
                              type="button"
                              className="zk-expand-btn"
                              onClick={() => toggleTopicExpand(app.id)}
                            >
                              {isExpanded ? 'Свернуть ∧' : 'Развернуть ∨'}
                            </button>
                          )}
                        </td>
                        <td>
                          <span className={`zk-status-badge ${statusInfo.className}`}>
                            <span className="zk-status-dot" />
                            <span>{statusInfo.label}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="zk-pagination-bar">
            <span className="zk-pagination-summary">
              Показано {paginatedApplications.length} из{' '}
              {filteredApplications.length === applications.length
                ? stats.totalStudents
                : filteredApplications.length}{' '}
              студентов
            </span>

            <div className="zk-pagination-controls" role="navigation" aria-label="Пагинация">
              <button
                type="button"
                className="zk-page-btn"
                aria-label="Предыдущая страница"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
              </button>

              {pageNumbers.map((token, index) =>
                typeof token === 'number' ? (
                  <button
                    key={token}
                    type="button"
                    className={`zk-page-btn ${
                      token === safePage ? 'zk-page-btn--active' : ''
                    }`}
                    onClick={() => setCurrentPage(token)}
                  >
                    {token}
                  </button>
                ) : (
                  <span key={`${token}-${index}`} className="zk-page-ellipsis">
                    …
                  </span>
                ),
              )}

              <button
                type="button"
                className="zk-page-btn"
                aria-label="Следующая страница"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>

        <section className="zk-card" aria-labelledby="zk-activity-title">
          <div className="zk-card-header">
            <h2 id="zk-activity-title" className="zk-section-title">
              Активность кафедры
            </h2>
          </div>

          <div className="zk-activity-list">
            {activities.map((item) => {
              const badge = ACTIVITY_BADGE_META[item.type];
              return (
                <article key={item.id} className="zk-activity-item">
                  <div className="zk-activity-main">
                    <div className="zk-activity-title">{item.title}</div>
                    <div className="zk-activity-meta">
                      <span>{formatActivityDate(item.timestamp, nowDate)}</span>
                      <span className="zk-meta-sep">•</span>
                      <span>
                        {item.metaLabel}: {item.metaValue}
                      </span>
                    </div>
                  </div>

                  <span className={`zk-act-badge ${badge.className}`}>
                    {item.type === 'approved' && <CheckCircle2 size={12} />}
                    {item.type === 'assigned' && <Clock size={12} />}
                    {item.type === 'rejected' && <XCircle size={12} />}
                    {item.type === 'rework' && <Clock size={12} />}
                    <span>{badge.label}</span>
                  </span>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};