import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  fetchDepartmentBookingRequests,
  fetchDepartmentSupervisorsDirectory,
  fetchDepartmentTopicProposals,
} from '../../shared/api/department';
import {
  buildPageTokens,
  buildSupervisorNameMap,
  getRequestStatusBadgeClass,
  mapBookingRequestToItem,
  mapTopicProposalToItem,
  type DepartmentRequestItem,
  type DepartmentRequestStatus,
  type DepartmentRequestType,
} from './zavkafHelpers';
import './ZavkaApplicationsPage.css';

export interface ZavkaApplicationsPageProps {
  onOpenDetails: (type: DepartmentRequestType, id: number) => void;
  onNavigate?: (page: string) => void;
}

type SortField =
  | 'studentName'
  | 'group'
  | 'supervisorName'
  | 'topicTitle'
  | 'createdAt'
  | 'status';

const PAGE_SIZE = 10;

export const ZavkaApplicationsPage: React.FC<ZavkaApplicationsPageProps> = ({
  onOpenDetails,
  onNavigate,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeType: DepartmentRequestType =
    searchParams.get('type') === 'proposal' ? 'proposal' : 'application';

  const [applications, setApplications] = useState<DepartmentRequestItem[]>([]);
  const [proposals, setProposals] = useState<DepartmentRequestItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DepartmentRequestStatus>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'name_asc' | 'name_desc'>('date_desc');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchAllData = useCallback(async () => {
    const [bookingsRes, proposalsRes, supervisorsRes] =
      await Promise.allSettled([
        fetchDepartmentBookingRequests(),
        fetchDepartmentTopicProposals(),
        fetchDepartmentSupervisorsDirectory(),
      ]);

    return { bookingsRes, proposalsRes, supervisorsRes };
  }, []);

  const applyAllData = useCallback(
    (payload: Awaited<ReturnType<typeof fetchAllData>>) => {
      const supervisorNames =
        payload.supervisorsRes.status === 'fulfilled'
          ? buildSupervisorNameMap(payload.supervisorsRes.value)
          : new Map<number, string>();

      const errors: string[] = [];

      if (payload.bookingsRes.status === 'fulfilled') {
        setApplications(
          payload.bookingsRes.value.map((row) =>
            mapBookingRequestToItem(row, supervisorNames),
          ),
        );
      } else {
        errors.push(
          payload.bookingsRes.reason instanceof Error
            ? payload.bookingsRes.reason.message
            : 'Не удалось загрузить заявки на темы.',
        );
      }

      if (payload.proposalsRes.status === 'fulfilled') {
        setProposals(
          payload.proposalsRes.value.map((row) => mapTopicProposalToItem(row)),
        );
      } else {
        errors.push(
          payload.proposalsRes.reason instanceof Error
            ? payload.proposalsRes.reason.message
            : 'Не удалось загрузить предложения тем.',
        );
      }

      setLoadError(errors.length > 0 ? errors.join(' ') : null);
    },
    [],
  );

  useEffect(() => {
    let active = true;

    void fetchAllData()
      .then((payload) => {
        if (!active) return;
        applyAllData(payload);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAllData, applyAllData]);

  const handleRetry = async () => {
    setIsLoading(true);
    setLoadError(null);
    const payload = await fetchAllData();
    applyAllData(payload);
    setIsLoading(false);
  };

  const handleTabSwitch = (nextType: DepartmentRequestType) => {
    setSearchParams({ type: nextType }, { replace: true });
    setGroupFilter('all');
    setStatusFilter('all');
    setCurrentPage(1);
  };

  const currentItems = activeType === 'proposal' ? proposals : applications;

  const groupOptions = useMemo(
    () =>
      Array.from(
        new Set(currentItems.map((item) => item.group).filter(Boolean)),
      ).sort(),
    [currentItems],
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();

    const matched = currentItems.filter((item) => {
      const matchesSearch =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.studentFullName.toLowerCase().includes(q) ||
        item.topicTitle.toLowerCase().includes(q) ||
        item.numberCode.toLowerCase().includes(q) ||
        (item.supervisorName?.toLowerCase().includes(q) ?? false) ||
        (item.supervisorFullName?.toLowerCase().includes(q) ?? false);

      const matchesGroup = groupFilter === 'all' || item.group === groupFilter;
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;

      return matchesSearch && matchesGroup && matchesStatus;
    });

    return [...matched].sort((a, b) => {
      if (sortField === 'createdAt') {
        const diff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return sortDir === 'asc' ? diff : -diff;
      }

      const valA =
        sortField === 'supervisorName'
          ? a.supervisorName ?? 'яяя'
          : String(a[sortField] ?? '');
      const valB =
        sortField === 'supervisorName'
          ? b.supervisorName ?? 'яяя'
          : String(b[sortField] ?? '');

      const cmp = valA.localeCompare(valB, 'ru', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [currentItems, search, groupFilter, statusFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const visibleItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredList.slice(start, start + PAGE_SIZE);
  }, [filteredList, safePage]);

  const pageTokens = useMemo(
    () => buildPageTokens(safePage, totalPages),
    [safePage, totalPages],
  );

  const handleSortDropdownChange = (
    value: 'date_desc' | 'name_asc' | 'name_desc',
  ) => {
    setSortBy(value);
    if (value === 'name_asc') {
      setSortField('studentName');
      setSortDir('asc');
    } else if (value === 'name_desc') {
      setSortField('studentName');
      setSortDir('desc');
    } else {
      setSortField('createdAt');
      setSortDir('desc');
    }
    setCurrentPage(1);
  };

  const handleColumnSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleReset = () => {
    setSearch('');
    setGroupFilter('all');
    setStatusFilter('all');
    setSortBy('date_desc');
    setSortField('createdAt');
    setSortDir('desc');
    setCurrentPage(1);
  };

  const renderSortIndicator = (field: SortField) => {
    if (sortField === field) {
      return (
        <span className="app-sort-arrow app-sort-arrow--active">
          {sortDir === 'asc' ? '↑' : '↓'}
        </span>
      );
    }
    return <span className="app-sort-arrow">⇅</span>;
  };

  return (
    <div className="app-page">
      <div className="app-header app-header--row">
        <div>
          <h1 className="app-title">Заявки и предложения тем</h1>
          <p className="app-subtitle">
            {activeType === 'application'
              ? `Заявки студентов на темы каталога · всего ${applications.length}`
              : `Студенческие предложения собственных тем ВКР · всего ${proposals.length}`}
          </p>
        </div>

        <button
          type="button"
          className="app-open-btn"
          disabled={isLoading}
          onClick={() => void handleRetry()}
        >
          <RotateCcw size={14} />
          <span>{isLoading ? 'Обновление...' : 'Обновить'}</span>
        </button>
      </div>

      <div className="app-segmented" role="tablist" aria-label="Тип обращений">
        <button
          type="button"
          role="tab"
          aria-selected={activeType === 'application'}
          className={`app-seg-btn ${
            activeType === 'application' ? 'app-seg-btn--active' : ''
          }`}
          onClick={() => handleTabSwitch('application')}
        >
          Заявки на темы · {applications.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeType === 'proposal'}
          className={`app-seg-btn ${
            activeType === 'proposal' ? 'app-seg-btn--active' : ''
          }`}
          onClick={() => handleTabSwitch('proposal')}
        >
          Предложения тем · {proposals.length}
        </button>
      </div>

      {loadError && (
        <div className="app-error-banner" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="app-retry-btn"
            onClick={() => void handleRetry()}
          >
            Повторить
          </button>
        </div>
      )}

      <div className="app-filters">
        <div className="app-search-wrap">
          <Search size={16} className="app-search-icon" />
          <input
            type="search"
            className="app-search-input"
            placeholder="Поиск по студенту, руководителю, номеру или теме"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <select
          aria-label="Группа"
          className="app-select"
          value={groupFilter}
          onChange={(e) => {
            setGroupFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">Группа: все</option>
          {groupOptions.map((grp) => (
            <option key={grp} value={grp}>
              Группа: {grp}
            </option>
          ))}
        </select>

        <select
          aria-label="Статус"
          className="app-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | DepartmentRequestStatus);
            setCurrentPage(1);
          }}
        >
          <option value="all">Статус: все</option>
          <option value="pending">На рассмотрении</option>
          {activeType === 'proposal' && (
            <option value="changes_requested">На доработке</option>
          )}
          <option value="approved">
            {activeType === 'proposal' ? 'Утверждено' : 'Одобрена'}
          </option>
          <option value="rejected">
            {activeType === 'proposal' ? 'Отклонено' : 'Отклонена'}
          </option>
          {activeType === 'application' && (
            <>
              <option value="withdrawn">Отозвана</option>
              <option value="expired">Просрочена</option>
            </>
          )}
        </select>

        <select
          aria-label="Сортировка"
          className="app-select"
          value={sortBy}
          onChange={(e) =>
            handleSortDropdownChange(
              e.target.value as 'date_desc' | 'name_asc' | 'name_desc',
            )
          }
        >
          <option value="date_desc">Сортировка: свежие сверху</option>
          <option value="name_asc">Сортировка: от А до Я</option>
          <option value="name_desc">Сортировка: от Я до А</option>
        </select>

        <button type="button" className="app-reset-btn" onClick={handleReset}>
          <RotateCcw size={15} />
          <span>Сбросить фильтры</span>
        </button>
      </div>

      <div className="app-card">
        <div className="app-table-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('studentName')}
                  >
                    <span>ФИО СТУДЕНТА</span>
                    {renderSortIndicator('studentName')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('group')}
                  >
                    <span>ГРУППА</span>
                    {renderSortIndicator('group')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('supervisorName')}
                  >
                    <span>
                      {activeType === 'proposal'
                        ? 'ЖЕЛАЕМЫЙ РУКОВОДИТЕЛЬ'
                        : 'РУКОВОДИТЕЛЬ'}
                    </span>
                    {renderSortIndicator('supervisorName')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('topicTitle')}
                  >
                    <span>ТЕМА ВКР</span>
                    {renderSortIndicator('topicTitle')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('createdAt')}
                  >
                    <span>ДАТА</span>
                    {renderSortIndicator('createdAt')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('status')}
                  >
                    <span>СТАТУС</span>
                    {renderSortIndicator('status')}
                  </button>
                </th>
                <th className="app-th-actions">ДЕЙСТВИЯ</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="app-empty-cell">
                    Загрузка данных...
                  </td>
                </tr>
              ) : visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="app-empty-cell">
                    {currentItems.length === 0
                      ? activeType === 'application'
                        ? 'Заявок на темы кафедры пока нет'
                        : 'Предложений тем от студентов пока нет'
                      : 'Записи по выбранным фильтрам не найдены'}
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const rowKey = `${item.type}-${item.id}`;
                  const isExpanded = expandedKeys.includes(rowKey);
                  const badgeClass = getRequestStatusBadgeClass(
                    item.status,
                    'app-badge',
                  );
                  const hasExpandableTopic = item.topicTitle.length > 56;

                  return (
                    <tr key={rowKey}>
                      <td className="app-student-cell">
                        {onNavigate ? (
                          <button
                            type="button"
                            className="app-student-btn"
                            onClick={() => onNavigate('supervisors')}
                          >
                            {item.studentName}
                          </button>
                        ) : (
                          <span className="app-student-name">
                            {item.studentName}
                          </span>
                        )}
                      </td>
                      <td className="app-muted">{item.group}</td>
                      <td>
                        {item.supervisorName ? (
                          onNavigate ? (
                            <button
                              type="button"
                              className="app-link-btn"
                              onClick={() => onNavigate('supervisors')}
                            >
                              {item.supervisorName}
                            </button>
                          ) : (
                            item.supervisorName
                          )
                        ) : (
                          <span className="app-muted">—</span>
                        )}
                      </td>
                      <td className="app-topic-cell">
                        <div
                          className={
                            isExpanded
                              ? 'app-topic-text app-topic-text--expanded'
                              : 'app-topic-text app-topic-text--clamped'
                          }
                        >
                          {item.topicTitle}
                        </div>
                        {hasExpandableTopic && (
                          <button
                            type="button"
                            className="app-toggle-topic"
                            onClick={() => toggleExpand(rowKey)}
                          >
                            {isExpanded ? 'Свернуть ∧' : 'Развернуть ∨'}
                          </button>
                        )}
                      </td>
                      <td className="app-muted app-date-cell">
                        {item.submittedDate}
                      </td>
                      <td>
                        <span className={`app-badge ${badgeClass}`}>
                          <span className="app-badge-dot" />
                          <span>{item.statusLabel}</span>
                        </span>
                      </td>
                      <td>
                        <div className="app-actions-cell">
                          <button
                            type="button"
                            className="app-open-btn"
                            onClick={() => onOpenDetails(item.type, item.id)}
                          >
                            <Eye size={14} />
                            <span>Открыть</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredList.length > 0 && (
          <div className="app-footer">
            <div className="app-summary">
              Показано {visibleItems.length} из {filteredList.length} записей
            </div>

            {totalPages > 1 && (
              <div
                className="app-pagination"
                aria-label="Навигация по страницам"
              >
                <button
                  type="button"
                  className="app-page-btn"
                  aria-label="Предыдущая страница"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={15} />
                </button>

                {pageTokens.map((token, idx) =>
                  typeof token === 'number' ? (
                    <button
                      key={token}
                      type="button"
                      className={`app-page-btn ${
                        safePage === token ? 'app-page-btn--active' : ''
                      }`}
                      onClick={() => setCurrentPage(token)}
                    >
                      {token}
                    </button>
                  ) : (
                    <span key={`${token}-${idx}`} className="app-page-dots">
                      ...
                    </span>
                  ),
                )}

                <button
                  type="button"
                  className="app-page-btn"
                  aria-label="Следующая страница"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
