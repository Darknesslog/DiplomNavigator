import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileCheck2,
  Link2,
  RotateCcw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { fetchZavkaStats, type ZavkaStats } from '../../shared/api/stats';
import {
  fetchDepartmentAttention,
  fetchDepartmentBookingRequests,
  fetchDepartmentSupervisorsDirectory,
  fetchDepartmentTopicProposals,
  reconcileDepartmentAttention,
  resolveDepartmentAttention,
  type AttentionSignalResponse,
} from '../../shared/api/department';
import {
  buildPageTokens,
  buildSupervisorNameMap,
  formatDateRu,
  formatRelativeDateTimeRu,
  getRequestStatusBadgeClass,
  mapBookingRequestToItem,
  mapTopicProposalToItem,
  type DepartmentRequestItem,
  type DepartmentRequestType,
} from './zavkafHelpers';
import './ZavkaDashboardPage.css';

export interface ZavkaDashboardPageProps {
  onNavigate?: (page: string) => void;
  onOpenRequest?: (type: DepartmentRequestType, id: number) => void;
}

const DELTA_STORAGE_KEY = 'diplom-navigator:zavkaf-stats-snapshot:v1';
const PAGE_SIZE = 5;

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
  onOpenRequest,
}) => {
  const [stats, setStats] = useState<ZavkaStats | null>(null);
  const [deltas, setDeltas] = useState<Record<keyof ZavkaStats, number | null>>({
    totalStudents: null,
    totalSupervisors: null,
    inProgress: null,
    pendingApplications: null,
  });
  const [requests, setRequests] = useState<DepartmentRequestItem[]>([]);
  const [signals, setSignals] = useState<AttentionSignalResponse[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [signalsError, setSignalsError] = useState<string | null>(null);

  const [resolvingSignalId, setResolvingSignalId] = useState<number | null>(null);
  const [resolveComment, setResolveComment] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [isSubmittingResolve, setIsSubmittingResolve] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedType, setSelectedType] = useState<'all' | DepartmentRequestType>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'name_asc' | 'name_desc'>('newest');
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const applyStatsUpdate = useCallback((nextStats: ZavkaStats) => {
    const previous = readPreviousStatsSnapshot();
    setDeltas(computeDeltas(nextStats, previous));
    setStats(nextStats);
    saveStatsSnapshot(nextStats);
  }, []);

  const fetchAllDashboardData = useCallback(async () => {
    const [statsRes, bookingsRes, proposalsRes, supervisorsRes, attentionRes] =
      await Promise.allSettled([
        fetchZavkaStats(),
        fetchDepartmentBookingRequests(),
        fetchDepartmentTopicProposals(),
        fetchDepartmentSupervisorsDirectory(),
        fetchDepartmentAttention(true),
      ]);

    const supervisorNames =
      supervisorsRes.status === 'fulfilled'
        ? buildSupervisorNameMap(supervisorsRes.value)
        : new Map<number, string>();

    return {
      statsRes,
      bookingsRes,
      proposalsRes,
      attentionRes,
      supervisorNames,
    };
  }, []);

  const applyDashboardPayload = useCallback(
    (payload: Awaited<ReturnType<typeof fetchAllDashboardData>>) => {
      if (payload.statsRes.status === 'fulfilled') {
        applyStatsUpdate(payload.statsRes.value);
        setStatsError(null);
      } else {
        setStatsError(
          payload.statsRes.reason instanceof Error
            ? payload.statsRes.reason.message
            : 'Не удалось загрузить сводку по кафедре.',
        );
      }

      const combined: DepartmentRequestItem[] = [];
      const reqErrors: string[] = [];

      if (payload.bookingsRes.status === 'fulfilled') {
        combined.push(
          ...payload.bookingsRes.value.map((row) =>
            mapBookingRequestToItem(row, payload.supervisorNames),
          ),
        );
      } else {
        reqErrors.push(
          payload.bookingsRes.reason instanceof Error
            ? payload.bookingsRes.reason.message
            : 'Не удалось загрузить заявки на темы.',
        );
      }

      if (payload.proposalsRes.status === 'fulfilled') {
        combined.push(
          ...payload.proposalsRes.value.map((row) => mapTopicProposalToItem(row)),
        );
      } else {
        reqErrors.push(
          payload.proposalsRes.reason instanceof Error
            ? payload.proposalsRes.reason.message
            : 'Не удалось загрузить предложения тем.',
        );
      }

      setRequests(combined);
      setRequestsError(reqErrors.length > 0 ? reqErrors.join(' ') : null);

      if (payload.attentionRes.status === 'fulfilled') {
        setSignals(payload.attentionRes.value);
        setSignalsError(null);
      } else {
        setSignalsError(
          payload.attentionRes.reason instanceof Error
            ? payload.attentionRes.reason.message
            : 'Не удалось загрузить сигналы внимания кафедры.',
        );
      }
    },
    [applyStatsUpdate],
  );

  useEffect(() => {
    let active = true;

    void fetchAllDashboardData()
      .then((payload) => {
        if (!active) return;
        applyDashboardPayload(payload);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAllDashboardData, applyDashboardPayload]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const payload = await fetchAllDashboardData();
      applyDashboardPayload(payload);
    } finally {
      setIsRefreshing(false);
      setIsLoading(false);
    }
  };

  const handleReconcileSignals = async () => {
    setIsReconciling(true);
    setSignalsError(null);
    try {
      await reconcileDepartmentAttention();
      const updated = await fetchDepartmentAttention(true);
      setSignals(updated);
    } catch (error: unknown) {
      setSignalsError(
        error instanceof Error
          ? error.message
          : 'Не удалось пересчитать сигналы внимания.',
      );
    } finally {
      setIsReconciling(false);
    }
  };

  const handleSubmitResolve = async (signalId: number) => {
    const trimmed = resolveComment.trim();
    if (!trimmed) {
      setResolveError('Укажите комментарий к закрытию инцидента.');
      return;
    }
    setIsSubmittingResolve(true);
    setResolveError(null);
    try {
      await resolveDepartmentAttention(signalId, trimmed);
      const updated = await fetchDepartmentAttention(true);
      setSignals(updated);
      setResolvingSignalId(null);
      setResolveComment('');
    } catch (error: unknown) {
      setResolveError(
        error instanceof Error
          ? error.message
          : 'Не удалось закрыть сигнал внимания.',
      );
    } finally {
      setIsSubmittingResolve(false);
    }
  };

  const groupOptions = useMemo(
    () => Array.from(new Set(requests.map((item) => item.group).filter(Boolean))).sort(),
    [requests],
  );

  const filteredRequests = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const list = requests.filter((item) => {
      const matchesSearch =
        !normalizedSearch ||
        item.studentName.toLowerCase().includes(normalizedSearch) ||
        item.studentFullName.toLowerCase().includes(normalizedSearch) ||
        (item.supervisorName?.toLowerCase().includes(normalizedSearch) ?? false) ||
        (item.supervisorFullName?.toLowerCase().includes(normalizedSearch) ?? false) ||
        item.topicTitle.toLowerCase().includes(normalizedSearch);

      const matchesGroup =
        selectedGroup === 'all' || item.group === selectedGroup;

      const matchesType =
        selectedType === 'all' || item.type === selectedType;

      return matchesSearch && matchesGroup && matchesType;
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
  }, [requests, searchQuery, selectedGroup, selectedType, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRequests = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRequests.slice(start, start + PAGE_SIZE);
  }, [filteredRequests, safePage]);

  const pageNumbers = useMemo(
    () => buildPageTokens(safePage, totalPages),
    [safePage, totalPages],
  );

  const toggleTopicExpand = (key: string) => {
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedGroup('all');
    setSelectedType('all');
    setSortOrder('newest');
    setCurrentPage(1);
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
    value: number | null;
    Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  }> = [
    {
      key: 'totalStudents',
      title: 'Студенты',
      value: stats?.totalStudents ?? null,
      Icon: Users,
    },
    {
      key: 'totalSupervisors',
      title: 'Руководители',
      value: stats?.totalSupervisors ?? null,
      Icon: UserCheck,
    },
    {
      key: 'inProgress',
      title: 'Активные закрепления',
      value: stats?.inProgress ?? null,
      Icon: Link2,
    },
    {
      key: 'pendingApplications',
      title: 'Заявки на рассмотрении',
      value: stats?.pendingApplications ?? null,
      Icon: FileCheck2,
    },
  ];

  return (
    <div className="zk-dashboard">
      <section className="zk-hero" aria-label="Сводка по кафедре">
        <div className="zk-page-head">
          <div>
            <h1 className="zk-page-title">Главная</h1>
            <p className="zk-page-subtitle">
              Сводка по кафедре, последние заявки студентов и сигналы внимания
            </p>
          </div>
          <button
            type="button"
            className="zk-refresh-btn"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing || isLoading}
          >
            <RotateCcw size={14} />
            <span>{isRefreshing || isLoading ? 'Обновление...' : 'Обновить сводку'}</span>
          </button>
        </div>

        {statsError && (
          <div className="zk-error-banner" role="alert">
            <span>{statsError}</span>
            <button
              type="button"
              className="zk-retry-btn"
              onClick={() => void handleRefresh()}
            >
              Повторить
            </button>
          </div>
        )}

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
                <strong className="zk-kpi-value">
                  {value === null ? (isLoading ? '…' : '—') : value}
                </strong>
                {renderDeltaBadge(deltas[key])}
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="zk-main-sections">
        <section className="zk-card" aria-labelledby="zk-recent-apps-title">
          <div className="zk-card-header zk-card-header--row">
            <div>
              <h2 id="zk-recent-apps-title" className="zk-section-title">
                Последние заявки и предложения тем
              </h2>
              <p className="zk-section-subtitle">
                Актуальные заявки на темы и студенческие предложения кафедры
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                className="zk-refresh-btn"
                onClick={() => onNavigate('applications')}
              >
                Все заявки
              </button>
            )}
          </div>

          {requestsError && (
            <div className="zk-error-banner" role="alert">
              <span>{requestsError}</span>
              <button
                type="button"
                className="zk-retry-btn"
                onClick={() => void handleRefresh()}
              >
                Повторить
              </button>
            </div>
          )}

          <div className="zk-filters-bar">
            <div className="zk-search-box">
              <Search size={15} className="zk-search-icon" />
              <input
                type="search"
                className="zk-search-input"
                placeholder="Поиск по студенту, руководителю или теме"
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
              aria-label="Тип обращения"
              className="zk-select"
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value as 'all' | DepartmentRequestType);
                setCurrentPage(1);
              }}
            >
              <option value="all">Тип: все</option>
              <option value="application">Заявки на темы</option>
              <option value="proposal">Предложения тем</option>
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
                  <th>ФИО СТУДЕНТА</th>
                  <th>ГРУППА</th>
                  <th>ТИП</th>
                  <th>РУКОВОДИТЕЛЬ</th>
                  <th>ТЕМА ВКР</th>
                  <th>СТАТУС</th>
                  <th>ДЕЙСТВИЯ</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="zk-empty-row">
                      Загрузка заявок...
                    </td>
                  </tr>
                ) : paginatedRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="zk-empty-row">
                      {requests.length === 0
                        ? 'Заявок и предложений тем пока нет'
                        : 'По заданным фильтрам заявок не найдено'}
                    </td>
                  </tr>
                ) : (
                  paginatedRequests.map((app) => {
                    const rowKey = `${app.type}-${app.id}`;
                    const isExpanded = expandedKeys.includes(rowKey);
                    const hasLongTopic = app.topicTitle.length > 48;
                    const badgeClass = getRequestStatusBadgeClass(
                      app.status,
                      'zk-status',
                    );
                    const rowActiveClass =
                      app.status === 'pending' ? 'zk-row--active' : '';

                    return (
                      <tr key={rowKey} className={rowActiveClass}>
                        <td>
                          {onNavigate ? (
                            <button
                              type="button"
                              className="zk-person-link zk-inline-link-btn"
                              onClick={() => onNavigate('supervisors')}
                            >
                              {app.studentName}
                            </button>
                          ) : (
                            app.studentName
                          )}
                        </td>
                        <td className="zk-muted-cell">{app.group}</td>
                        <td className="zk-muted-cell">
                          {app.type === 'application'
                            ? 'Заявка'
                            : 'Предложение'}
                        </td>
                        <td>
                          {app.supervisorName ? (
                            onNavigate ? (
                              <button
                                type="button"
                                className="zk-person-link zk-inline-link-btn"
                                onClick={() => onNavigate('supervisors')}
                              >
                                {app.supervisorName}
                              </button>
                            ) : (
                              app.supervisorName
                            )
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
                              onClick={() => toggleTopicExpand(rowKey)}
                            >
                              {isExpanded ? 'Свернуть ∧' : 'Развернуть ∨'}
                            </button>
                          )}
                        </td>
                        <td>
                          <span className={`zk-status-badge ${badgeClass}`}>
                            <span className="zk-status-dot" />
                            <span>{app.statusLabel}</span>
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="zk-open-mini-btn"
                            onClick={() => {
                              if (onOpenRequest) {
                                onOpenRequest(app.type, app.id);
                              } else {
                                onNavigate?.('applications');
                              }
                            }}
                          >
                            <Eye size={13} />
                            <span>Открыть</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredRequests.length > 0 && (
            <div className="zk-pagination-bar">
              <span className="zk-pagination-summary">
                Показано {paginatedRequests.length} из {filteredRequests.length}{' '}
                записей
              </span>

              {totalPages > 1 && (
                <div
                  className="zk-pagination-controls"
                  role="navigation"
                  aria-label="Пагинация"
                >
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
                      <span
                        key={`${token}-${index}`}
                        className="zk-page-ellipsis"
                      >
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
              )}
            </div>
          )}
        </section>

        <section className="zk-card" aria-labelledby="zk-activity-title">
          <div className="zk-card-header zk-card-header--row">
            <div>
              <h2 id="zk-activity-title" className="zk-section-title">
                Сигналы внимания и инциденты кафедры
              </h2>
              <p className="zk-section-subtitle">
                Контроль сроков этапов ВКР и статуса инцидентов по данным кафедры
              </p>
            </div>
            <div className="zk-header-actions">
              <button
                type="button"
                className="zk-refresh-btn"
                onClick={() => void handleReconcileSignals()}
                disabled={isReconciling}
              >
                <RotateCcw size={14} />
                <span>
                  {isReconciling ? 'Пересчёт...' : 'Пересчитать сигналы'}
                </span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  className="zk-refresh-btn"
                  onClick={() => onNavigate('supervisors')}
                >
                  К руководителям
                </button>
              )}
            </div>
          </div>

          {signalsError && (
            <div className="zk-error-banner" role="alert">
              <span>{signalsError}</span>
              <button
                type="button"
                className="zk-retry-btn"
                onClick={() => void handleRefresh()}
              >
                Повторить
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="zk-empty-row">Загрузка сигналов внимания...</div>
          ) : signals.length === 0 ? (
            <div className="zk-empty-row">
              Сигналов внимания и открытых инцидентов по кафедре нет
            </div>
          ) : (
            <div className="zk-activity-list">
              {signals.map((signal) => {
                const isResolved = signal.status === 'resolved';
                const isResolving = resolvingSignalId === signal.id;

                return (
                  <article key={signal.id} className="zk-activity-item zk-activity-item--col">
                    <div className="zk-activity-top">
                      <div className="zk-activity-main">
                        <div className="zk-activity-title">
                          {signal.student_name} — {signal.stage_title}
                        </div>
                        <div className="zk-activity-meta">
                          <span>{formatRelativeDateTimeRu(signal.triggered_at)}</span>
                          <span className="zk-meta-sep">•</span>
                          <span>Тема: {signal.topic_title}</span>
                          <span className="zk-meta-sep">•</span>
                          <span>Срок: {formatDateRu(signal.due_at)}</span>
                          <span className="zk-meta-sep">•</span>
                          <span>Причина: {signal.reason}</span>
                        </div>
                        {signal.resolution_comment && (
                          <div className="zk-activity-resolution">
                            Комментарий закрытия: {signal.resolution_comment}
                          </div>
                        )}
                      </div>

                      <div className="zk-activity-right">
                        <span
                          className={`zk-act-badge ${
                            isResolved
                              ? 'zk-act-badge--approved'
                              : 'zk-act-badge--rejected'
                          }`}
                        >
                          {isResolved ? (
                            <CheckCircle2 size={12} />
                          ) : (
                            <AlertTriangle size={12} />
                          )}
                          <span>{isResolved ? 'РЕШЁН' : 'ТРЕБУЕТ ВНИМАНИЯ'}</span>
                        </span>

                        {!isResolved && !isResolving && (
                          <button
                            type="button"
                            className="zk-open-mini-btn"
                            onClick={() => {
                              setResolvingSignalId(signal.id);
                              setResolveComment('');
                              setResolveError(null);
                            }}
                          >
                            <Clock size={12} />
                            <span>Закрыть</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isResolving && (
                      <div className="zk-resolve-box">
                        <input
                          type="text"
                          className="zk-resolve-input"
                          placeholder="Комментарий заведующего к закрытию инцидента..."
                          value={resolveComment}
                          onChange={(e) => setResolveComment(e.target.value)}
                        />
                        <button
                          type="button"
                          className="zk-retry-btn"
                          disabled={isSubmittingResolve}
                          onClick={() => void handleSubmitResolve(signal.id)}
                        >
                          {isSubmittingResolve ? 'Сохранение...' : 'Подтвердить'}
                        </button>
                        <button
                          type="button"
                          className="zk-refresh-btn"
                          disabled={isSubmittingResolve}
                          onClick={() => {
                            setResolvingSignalId(null);
                            setResolveComment('');
                            setResolveError(null);
                          }}
                        >
                          Отмена
                        </button>
                        {resolveError && (
                          <span className="zk-inline-error" role="alert">
                            {resolveError}
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
