import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  fetchSupervisors,
  type SupervisorLoad,
} from '../../shared/api/supervisors';
import {
  approveTopicDeletionRequest,
  createDepartmentTopic,
  fetchAcademicPeriods,
  fetchDepartmentTopics,
  fetchTopicDeletionRequests,
  moderateDepartmentTopic,
  rejectTopicDeletionRequest,
  updateDepartmentTopicCapacity,
  type AcademicPeriodResponse,
  type DepartmentTopicResponse,
  type DepartmentTopicStatus,
  type TopicDeletionRequestResponse,
} from '../../shared/api/department';
import {
  buildPageTokens,
  formatDateTimeRu,
  formatShortName,
  getTopicStatusBadgeClass,
} from './zavkafHelpers';
import './ZavkaTopicsPage.css';

const PAGE_SIZE = 10;

export const ZavkaTopicsPage: React.FC = () => {
  const [topics, setTopics] = useState<DepartmentTopicResponse[]>([]);
  const [supervisors, setSupervisors] = useState<SupervisorLoad[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<
    TopicDeletionRequestResponse[]
  >([]);
  const [periods, setPeriods] = useState<AcademicPeriodResponse[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | DepartmentTopicStatus
  >('all');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Drawer moderation & capacity state
  const [moderationComment, setModerationComment] = useState('');
  const [capacityInput, setCapacityInput] = useState('1');
  const [capacityIncreaseLimit, setCapacityIncreaseLimit] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerSuccess, setDrawerSuccess] = useState<string | null>(null);
  const [isMutatingTopic, setIsMutatingTopic] = useState(false);

  // Deletion request handling state
  const [deletionComments, setDeletionComments] = useState<
    Record<number, string>
  >({});
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [processingDeletionId, setProcessingDeletionId] = useState<
    number | null
  >(null);

  // Create topic modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createPeriodId, setCreatePeriodId] = useState('');
  const [createSupervisorId, setCreateSupervisorId] = useState('');
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createCategory, setCreateCategory] = useState('');
  const [createProgramCode, setCreateProgramCode] = useState('');
  const [createSource, setCreateSource] = useState<'teacher' | 'company'>(
    'teacher',
  );
  const [createCompanyName, setCreateCompanyName] = useState('');
  const [createMaxStudents, setCreateMaxStudents] = useState('1');
  const [createIncreaseLimit, setCreateIncreaseLimit] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);

  const fetchAllData = useCallback(async () => {
    const [topicsRes, supRes, delRes, periodsRes] = await Promise.allSettled([
      fetchDepartmentTopics(),
      fetchSupervisors(true),
      fetchTopicDeletionRequests(),
      fetchAcademicPeriods(),
    ]);
    return { topicsRes, supRes, delRes, periodsRes };
  }, []);

  const applyAllData = useCallback(
    (payload: Awaited<ReturnType<typeof fetchAllData>>) => {
      const errors: string[] = [];

      if (payload.topicsRes.status === 'fulfilled') {
        setTopics(payload.topicsRes.value);
      } else {
        errors.push(
          payload.topicsRes.reason instanceof Error
            ? payload.topicsRes.reason.message
            : 'Не удалось загрузить темы кафедры.',
        );
      }

      if (payload.supRes.status === 'fulfilled') {
        setSupervisors(payload.supRes.value);
      } else {
        errors.push(
          payload.supRes.reason instanceof Error
            ? payload.supRes.reason.message
            : 'Не удалось загрузить руководителей.',
        );
      }

      if (payload.delRes.status === 'fulfilled') {
        setDeletionRequests(payload.delRes.value);
      } else {
        errors.push(
          payload.delRes.reason instanceof Error
            ? payload.delRes.reason.message
            : 'Не удалось загрузить запросы на удаление тем.',
        );
      }

      if (payload.periodsRes.status === 'fulfilled') {
        setPeriods(payload.periodsRes.value);
      }

      setLoadError(errors.length > 0 ? errors.join(' ') : null);
    },
    [],
  );

  const reloadAllData = useCallback(async () => {
    const payload = await fetchAllData();
    applyAllData(payload);
  }, [fetchAllData, applyAllData]);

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
    await reloadAllData();
    setIsLoading(false);
  };

  const supervisorById = useMemo(() => {
    const map = new Map<number, SupervisorLoad>();
    for (const sup of supervisors) {
      map.set(sup.id, sup);
    }
    return map;
  }, [supervisors]);

  const topicById = useMemo(() => {
    const map = new Map<number, DepartmentTopicResponse>();
    for (const topic of topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [topics]);

  const pendingDeletionRequests = useMemo(
    () => deletionRequests.filter((req) => req.status === 'pending'),
    [deletionRequests],
  );

  const directions = useMemo(
    () =>
      Array.from(
        new Set(
          topics
            .map((t) => t.program_code)
            .filter((code): code is string => Boolean(code)),
        ),
      ).sort(),
    [topics],
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = topics.filter((item) => {
      const supName = supervisorById.get(item.supervisor_id)?.name ?? '';
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      const matchesDirection =
        directionFilter === 'all' || item.program_code === directionFilter;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        supName.toLowerCase().includes(q) ||
        (item.program_code?.toLowerCase().includes(q) ?? false) ||
        (item.category?.toLowerCase().includes(q) ?? false);

      return matchesStatus && matchesDirection && matchesSearch;
    });

    return [...list].sort((a, b) => {
      const cmp = a.title.localeCompare(b.title, 'ru');
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [
    topics,
    supervisorById,
    searchQuery,
    statusFilter,
    directionFilter,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTopics.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedTopics = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTopics.slice(start, start + PAGE_SIZE);
  }, [filteredTopics, safePage]);

  const pageTokens = useMemo(
    () => buildPageTokens(safePage, totalPages),
    [safePage, totalPages],
  );

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId],
  );

  const selectedTopicSupervisor = selectedTopic
    ? supervisorById.get(selectedTopic.supervisor_id) ?? null
    : null;

  const selectedTopicStudents = useMemo(() => {
    if (!selectedTopic || !selectedTopicSupervisor) return [];
    return selectedTopicSupervisor.students.filter(
      (st) => st.topic === selectedTopic.title,
    );
  }, [selectedTopic, selectedTopicSupervisor]);

  const selectedTopicPendingDeletion = useMemo(() => {
    if (!selectedTopic) return null;
    return (
      pendingDeletionRequests.find((req) => req.topic_id === selectedTopic.id) ??
      null
    );
  }, [selectedTopic, pendingDeletionRequests]);

  const handleOpenTopic = (topic: DepartmentTopicResponse) => {
    setSelectedTopicId(topic.id);
    setModerationComment(topic.last_moderation_comment ?? '');
    setCapacityInput(String(topic.max_students));
    setCapacityIncreaseLimit(false);
    setDrawerError(null);
    setDrawerSuccess(null);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setDirectionFilter('all');
    setSortOrder('asc');
    setCurrentPage(1);
  };

  const toggleExpand = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleModerate = async (
    nextStatus: 'published' | 'changes_requested' | 'rejected' | 'archived',
  ) => {
    if (!selectedTopic) return;
    const trimmedComment = moderationComment.trim();

    if (nextStatus === 'changes_requested' && !trimmedComment) {
      setDrawerError(
        'Укажите комментарий при возврате темы на доработку.',
      );
      return;
    }

    setIsMutatingTopic(true);
    setDrawerError(null);
    setDrawerSuccess(null);
    try {
      const updated = await moderateDepartmentTopic(selectedTopic.id, {
        status: nextStatus,
        comment: trimmedComment || null,
      });
      await reloadAllData();
      setCapacityInput(String(updated.max_students));
      setDrawerSuccess(`Статус темы обновлён: ${updated.status_label}.`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error
          ? error.message
          : 'Не удалось обновить статус темы.',
      );
    } finally {
      setIsMutatingTopic(false);
    }
  };

  const handleUpdateCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopic) return;
    const parsed = Number(capacityInput);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setDrawerError('Количество мест должно быть целым числом не меньше 1.');
      return;
    }

    setIsMutatingTopic(true);
    setDrawerError(null);
    setDrawerSuccess(null);
    try {
      const updated = await updateDepartmentTopicCapacity(selectedTopic.id, {
        max_students: parsed,
        increase_supervisor_limit: capacityIncreaseLimit,
      });
      await reloadAllData();
      setCapacityInput(String(updated.max_students));
      setDrawerSuccess(`Лимит мест по теме обновлён до ${updated.max_students}.`);
    } catch (error: unknown) {
      setDrawerError(
        error instanceof Error
          ? error.message
          : 'Не удалось обновить лимит мест темы.',
      );
    } finally {
      setIsMutatingTopic(false);
    }
  };

  const handleDeletionDecision = async (
    requestId: number,
    approve: boolean,
  ) => {
    setProcessingDeletionId(requestId);
    setDeletionError(null);
    setDrawerError(null);
    try {
      const comment = deletionComments[requestId]?.trim() || null;
      if (approve) {
        await approveTopicDeletionRequest(requestId, comment);
      } else {
        await rejectTopicDeletionRequest(requestId, comment);
      }
      await reloadAllData();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Не удалось обработать запрос на удаление темы.';
      setDeletionError(message);
      setDrawerError(message);
    } finally {
      setProcessingDeletionId(null);
    }
  };

  const openCreateModal = () => {
    setCreatePeriodId(periods[0] ? String(periods[0].id) : '');
    setCreateSupervisorId(supervisors[0] ? String(supervisors[0].id) : '');
    setCreateTitle('');
    setCreateDescription('');
    setCreateCategory('');
    setCreateProgramCode('');
    setCreateSource('teacher');
    setCreateCompanyName('');
    setCreateMaxStudents('1');
    setCreateIncreaseLimit(false);
    setCreateError(null);
    setCreateModalOpen(true);
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const periodId = Number(createPeriodId);
    const supervisorId = Number(createSupervisorId);
    const maxStudents = Number(createMaxStudents);
    const title = createTitle.trim();
    const description = createDescription.trim();
    const programCode = createProgramCode.trim();
    const companyName = createCompanyName.trim();

    if (!periodId) {
      setCreateError('Выберите учебный период.');
      return;
    }
    if (!supervisorId) {
      setCreateError('Выберите научного руководителя.');
      return;
    }
    if (!title || !description) {
      setCreateError('Заполните название и описание темы.');
      return;
    }
    if (createSource === 'company' && !companyName) {
      setCreateError('Для темы от партнёра укажите название компании.');
      return;
    }
    if (programCode && !/^\d{2}\.\d{2}\.\d{2}$/.test(programCode)) {
      setCreateError('Код направления должен быть в формате XX.XX.XX (например, 09.03.04).');
      return;
    }
    if (!Number.isInteger(maxStudents) || maxStudents < 1) {
      setCreateError('Укажите корректное количество мест (минимум 1).');
      return;
    }

    setIsCreatingTopic(true);
    setCreateError(null);
    try {
      await createDepartmentTopic({
        period_id: periodId,
        supervisor_id: supervisorId,
        title,
        description,
        category: createCategory.trim() || null,
        program_code: programCode || null,
        source: createSource,
        company_name: createSource === 'company' ? companyName : null,
        max_students: maxStudents,
        increase_supervisor_limit: createIncreaseLimit,
      });
      await reloadAllData();
      setCreateModalOpen(false);
    } catch (error: unknown) {
      setCreateError(
        error instanceof Error ? error.message : 'Не удалось создать тему.',
      );
    } finally {
      setIsCreatingTopic(false);
    }
  };

  return (
    <div className="top-page">
      <div className="top-header top-header--row">
        <div>
          <h1 className="top-title">Темы кафедры</h1>
          <p className="top-subtitle">
            Модерация, лимиты мест и запросы на удаление тем ВКР · всего{' '}
            {topics.length}
          </p>
        </div>
        <button
          type="button"
          className="top-create-btn"
          onClick={openCreateModal}
        >
          <Plus size={16} />
          <span>Создать тему</span>
        </button>
      </div>

      {loadError && (
        <div className="top-error-banner" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="top-retry-btn"
            onClick={() => void handleRetry()}
          >
            Повторить
          </button>
        </div>
      )}

      {pendingDeletionRequests.length > 0 && (
        <section
          className="top-deletions-card"
          aria-label="Запросы на удаление тем"
        >
          <div className="top-deletions-head">
            <Trash2 size={16} />
            <h2>
              Запросы на удаление тем · {pendingDeletionRequests.length}
            </h2>
          </div>
          {deletionError && (
            <div className="top-inline-error" role="alert">
              {deletionError}
            </div>
          )}
          <div className="top-deletions-list">
            {pendingDeletionRequests.map((req) => {
              const relatedTopic = topicById.get(req.topic_id);
              const isBusy = processingDeletionId === req.id;

              return (
                <div key={req.id} className="top-deletion-row">
                  <div className="top-deletion-info">
                    <div className="top-deletion-title">
                      {relatedTopic?.title ?? `Тема #${req.topic_id}`}
                    </div>
                    <div className="top-deletion-meta">
                      Создан: {formatDateTimeRu(req.created_at)}
                      {req.reason ? ` · Причина: ${req.reason}` : ''}
                    </div>
                  </div>
                  <div className="top-deletion-controls">
                    <input
                      type="text"
                      className="top-deletion-input"
                      placeholder="Комментарий (необязательно)"
                      value={deletionComments[req.id] ?? ''}
                      onChange={(e) =>
                        setDeletionComments((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="top-approve-mini-btn"
                      disabled={isBusy}
                      onClick={() => void handleDeletionDecision(req.id, true)}
                    >
                      <Check size={14} />
                      <span>Одобрить</span>
                    </button>
                    <button
                      type="button"
                      className="top-reject-mini-btn"
                      disabled={isBusy}
                      onClick={() => void handleDeletionDecision(req.id, false)}
                    >
                      <X size={14} />
                      <span>Отклонить</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="top-filters-bar">
        <div className="top-search-box">
          <Search size={16} className="top-search-icon" />
          <input
            type="text"
            className="top-search-input"
            placeholder="Поиск по названию, руководителю или направлению"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <select
          aria-label="Статус"
          className="top-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | DepartmentTopicStatus);
            setCurrentPage(1);
          }}
        >
          <option value="all">Статус: все</option>
          <option value="draft">Предложена (на модерации)</option>
          <option value="published">Опубликована</option>
          <option value="changes_requested">Требует доработки</option>
          <option value="rejected">Отклонена</option>
          <option value="archived">В архиве</option>
        </select>

        <select
          aria-label="Направление"
          className="top-select"
          value={directionFilter}
          onChange={(e) => {
            setDirectionFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">Направление: все</option>
          {directions.map((dir) => (
            <option key={dir} value={dir}>
              Направление: {dir}
            </option>
          ))}
        </select>

        <select
          aria-label="Сортировка"
          className="top-select"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
        >
          <option value="asc">Сортировка: от А до Я</option>
          <option value="desc">Сортировка: от Я до А</option>
        </select>

        <button
          type="button"
          className="top-reset-btn"
          onClick={handleResetFilters}
        >
          <RotateCcw size={15} />
          <span>Сбросить фильтры</span>
        </button>
      </div>

      <div className="top-table-wrap">
        <table className="top-table">
          <thead>
            <tr>
              <th>НАЗВАНИЕ ТЕМЫ ВКР</th>
              <th>НАУЧНЫЙ РУКОВОДИТЕЛЬ</th>
              <th>МЕСТА (ЗАНЯТО / ЛИМИТ)</th>
              <th>НАПРАВЛЕНИЕ</th>
              <th>СТАТУС</th>
              <th>ДЕЙСТВИЯ</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="top-empty-cell">
                  Загрузка тем кафедры...
                </td>
              </tr>
            ) : paginatedTopics.length === 0 ? (
              <tr>
                <td colSpan={6} className="top-empty-cell">
                  {topics.length === 0
                    ? 'Тем кафедры пока нет'
                    : 'Темы по заданным фильтрам не найдены'}
                </td>
              </tr>
            ) : (
              paginatedTopics.map((topic) => {
                const isSelected = selectedTopicId === topic.id;
                const isExpanded = Boolean(expandedIds[topic.id]);
                const sup = supervisorById.get(topic.supervisor_id);
                const badgeClass = getTopicStatusBadgeClass(topic.status);
                const hasPendingDeletion = pendingDeletionRequests.some(
                  (r) => r.topic_id === topic.id,
                );

                return (
                  <tr
                    key={topic.id}
                    className={`top-row ${
                      isSelected ? 'top-row--selected' : ''
                    }`}
                    onClick={() => handleOpenTopic(topic)}
                  >
                    <td className="top-title-cell">
                      <div
                        className={
                          isExpanded
                            ? 'top-topic-text top-topic-text--expanded'
                            : 'top-topic-text'
                        }
                      >
                        {topic.title}
                      </div>
                      {topic.title.length > 56 && (
                        <button
                          type="button"
                          className="top-expand-btn"
                          onClick={(e) => toggleExpand(e, topic.id)}
                        >
                          <span>{isExpanded ? 'Свернуть' : 'Развернуть'}</span>
                          {isExpanded ? (
                            <ChevronUp size={13} />
                          ) : (
                            <ChevronDown size={13} />
                          )}
                        </button>
                      )}
                      {hasPendingDeletion && (
                        <div className="top-deletion-tag">
                          Запрос на удаление
                        </div>
                      )}
                    </td>

                    <td>
                      {sup ? (
                        <button
                          type="button"
                          className="top-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenTopic(topic);
                          }}
                        >
                          {formatShortName(sup.name)}
                        </button>
                      ) : (
                        <span className="top-dash">
                          Руководитель #{topic.supervisor_id}
                        </span>
                      )}
                    </td>

                    <td>
                      <strong className="top-count-num">
                        {topic.active_assignment_count} / {topic.max_students}
                      </strong>{' '}
                      <span className="top-count-unit">
                        (своб. {topic.available_places})
                      </span>
                    </td>

                    <td>{topic.program_code || '—'}</td>

                    <td>
                      <span className={`top-badge ${badgeClass}`}>
                        <span className="top-badge-dot" />
                        <span>{topic.status_label}</span>
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="top-open-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenTopic(topic);
                        }}
                      >
                        <Eye size={14} />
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

      {filteredTopics.length > 0 && (
        <div className="top-pagination-bar">
          <span className="top-pagination-info">
            Показано {paginatedTopics.length} из {filteredTopics.length} тем
          </span>

          {totalPages > 1 && (
            <nav className="top-pagination" aria-label="Пагинация тем">
              <button
                type="button"
                className="top-page-btn"
                aria-label="Предыдущая страница"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} />
              </button>

              {pageTokens.map((item, idx) =>
                typeof item === 'number' ? (
                  <button
                    key={item}
                    type="button"
                    className={`top-page-btn ${
                      safePage === item ? 'top-page-btn--active' : ''
                    }`}
                    onClick={() => setCurrentPage(item)}
                  >
                    {item}
                  </button>
                ) : (
                  <span key={`${item}-${idx}`} className="top-page-dots">
                    ...
                  </span>
                ),
              )}

              <button
                type="button"
                className="top-page-btn"
                aria-label="Следующая страница"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
              >
                <ChevronRight size={15} />
              </button>
            </nav>
          )}
        </div>
      )}

      {selectedTopic && (
        <div
          className="top-drawer-backdrop"
          onClick={() => setSelectedTopicId(null)}
        >
          <aside
            className="top-drawer"
            aria-label="Карточка темы"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="top-drawer-header">
              <h2 className="top-drawer-title">Карточка темы #{selectedTopic.id}</h2>
              <button
                type="button"
                className="top-drawer-close"
                aria-label="Закрыть карточку темы"
                onClick={() => setSelectedTopicId(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="top-drawer-body">
              <section className="top-drawer-section">
                <div className="top-drawer-kicker">ТЕМА ВКР</div>
                <h3 className="top-drawer-topic-heading">
                  {selectedTopic.title}
                </h3>
                <div className="top-drawer-badges">
                  <span
                    className={`top-badge ${getTopicStatusBadgeClass(
                      selectedTopic.status,
                    )}`}
                  >
                    <span className="top-badge-dot" />
                    <span>{selectedTopic.status_label}</span>
                  </span>
                  <span className="top-meta-pill">
                    {selectedTopic.source_label}
                  </span>
                  {selectedTopic.program_code && (
                    <span className="top-meta-pill">
                      {selectedTopic.program_code}
                    </span>
                  )}
                  {selectedTopic.category && (
                    <span className="top-meta-pill">
                      {selectedTopic.category}
                    </span>
                  )}
                </div>
              </section>

              <section className="top-drawer-section top-drawer-section--bordered">
                <div className="top-drawer-kicker">ОПИСАНИЕ</div>
                <p className="top-drawer-desc">{selectedTopic.description}</p>
                {selectedTopic.company_name && (
                  <div className="top-drawer-sup-role">
                    Партнёр: {selectedTopic.company_name}
                  </div>
                )}
                {selectedTopic.last_moderation_comment && (
                  <div className="top-moderation-note">
                    Последний комментарий модерации:{' '}
                    {selectedTopic.last_moderation_comment}
                  </div>
                )}
              </section>

              <section className="top-drawer-section top-drawer-section--bordered">
                <div className="top-drawer-kicker">НАУЧНЫЙ РУКОВОДИТЕЛЬ</div>
                <div className="top-drawer-sup-name">
                  {selectedTopicSupervisor?.name ??
                    `Руководитель #${selectedTopic.supervisor_id}`}
                </div>
                <div className="top-drawer-sup-load">
                  <Users size={14} />
                  <span>
                    Плановая нагрузка: {selectedTopic.planned_supervisor_load} из{' '}
                    {selectedTopic.supervisor_max_students}
                    {selectedTopic.planned_load_exceeds_limit
                      ? ' (выше лимита)'
                      : ''}
                  </span>
                </div>
              </section>

              <section className="top-drawer-section top-drawer-section--bordered">
                <div className="top-drawer-kicker">
                  НАЗНАЧЕННЫЕ СТУДЕНТЫ · {selectedTopic.active_assignment_count}{' '}
                  из {selectedTopic.max_students}
                </div>
                {selectedTopicStudents.length === 0 ? (
                  <p className="top-drawer-sup-role">
                    {selectedTopic.active_assignment_count === 0
                      ? 'На тему пока не назначено ни одного студента.'
                      : `Активных закреплений: ${selectedTopic.active_assignment_count}.`}
                  </p>
                ) : (
                  <div className="top-students-stack">
                    {selectedTopicStudents.map((st) => (
                      <div key={st.id} className="top-student-card">
                        <div className="top-student-card-top">
                          <span className="top-student-card-name">
                            {formatShortName(st.name)}
                          </span>
                          <span className="top-group-pill">{st.group}</span>
                        </div>
                        <div className="top-student-stage-note top-student-stage-note--ok">
                          Этап: {st.stage} · {Math.round(st.progress)}%
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {selectedTopic.status !== 'archived' && (
                <section className="top-drawer-section top-drawer-section--bordered">
                  <div className="top-drawer-kicker">МОДЕРАЦИЯ ТЕМЫ</div>
                  <textarea
                    rows={3}
                    className="top-modal-textarea"
                    placeholder="Комментарий модерации (обязателен для возврата на доработку)..."
                    value={moderationComment}
                    onChange={(e) => setModerationComment(e.target.value)}
                  />
                  <div className="top-drawer-btn-group">
                    {(selectedTopic.status === 'draft' ||
                      selectedTopic.status === 'changes_requested') && (
                      <>
                        <button
                          type="button"
                          className="top-approve-mini-btn"
                          disabled={isMutatingTopic}
                          onClick={() => void handleModerate('published')}
                        >
                          Опубликовать
                        </button>
                        <button
                          type="button"
                          className="top-rework-mini-btn"
                          disabled={isMutatingTopic}
                          onClick={() =>
                            void handleModerate('changes_requested')
                          }
                        >
                          На доработку
                        </button>
                      </>
                    )}
                    {selectedTopic.status !== 'rejected' && (
                      <button
                        type="button"
                        className="top-reject-mini-btn"
                        disabled={isMutatingTopic}
                        onClick={() => void handleModerate('rejected')}
                      >
                        Отклонить
                      </button>
                    )}
                    <button
                      type="button"
                      className="top-drawer-close-btn"
                      disabled={isMutatingTopic}
                      onClick={() => void handleModerate('archived')}
                    >
                      В архив
                    </button>
                  </div>
                </section>
              )}

              {selectedTopic.status !== 'archived' &&
                selectedTopic.status !== 'rejected' && (
                  <section className="top-drawer-section top-drawer-section--bordered">
                    <div className="top-drawer-kicker">ЛИМИТ МЕСТ ПО ТЕМЕ</div>
                    <form
                      className="top-capacity-form"
                      onSubmit={handleUpdateCapacity}
                    >
                      <div className="top-capacity-row">
                        <input
                          type="number"
                          min={1}
                          className="top-modal-input"
                          aria-label="Количество мест"
                          value={capacityInput}
                          onChange={(e) => setCapacityInput(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="top-drawer-reassign-btn"
                          disabled={isMutatingTopic}
                        >
                          Сохранить лимит
                        </button>
                      </div>
                      <label className="top-modal-checkbox">
                        <input
                          type="checkbox"
                          checked={capacityIncreaseLimit}
                          onChange={(e) =>
                            setCapacityIncreaseLimit(e.target.checked)
                          }
                        />
                        <span>Повысить лимит научрука при необходимости</span>
                      </label>
                    </form>
                  </section>
                )}

              {selectedTopicPendingDeletion && (
                <section className="top-drawer-section top-drawer-section--bordered">
                  <div className="top-drawer-kicker">
                    ЗАПРОС НА УДАЛЕНИЕ ТЕМЫ
                  </div>
                  <p className="top-drawer-desc">
                    {selectedTopicPendingDeletion.reason ||
                      'Причина не указана.'}
                  </p>
                  <div className="top-drawer-btn-group">
                    <button
                      type="button"
                      className="top-approve-mini-btn"
                      disabled={
                        processingDeletionId === selectedTopicPendingDeletion.id
                      }
                      onClick={() =>
                        void handleDeletionDecision(
                          selectedTopicPendingDeletion.id,
                          true,
                        )
                      }
                    >
                      Одобрить удаление
                    </button>
                    <button
                      type="button"
                      className="top-reject-mini-btn"
                      disabled={
                        processingDeletionId === selectedTopicPendingDeletion.id
                      }
                      onClick={() =>
                        void handleDeletionDecision(
                          selectedTopicPendingDeletion.id,
                          false,
                        )
                      }
                    >
                      Отклонить запрос
                    </button>
                  </div>
                </section>
              )}

              {drawerError && (
                <div className="top-inline-error" role="alert">
                  {drawerError}
                </div>
              )}
              {drawerSuccess && (
                <div className="top-inline-success">{drawerSuccess}</div>
              )}
            </div>

            <div className="top-drawer-footer">
              <button
                type="button"
                className="top-drawer-close-btn"
                onClick={() => setSelectedTopicId(null)}
              >
                Закрыть
              </button>
            </div>
          </aside>
        </div>
      )}

      {createModalOpen && (
        <div
          className="top-modal-backdrop"
          onClick={() => setCreateModalOpen(false)}
        >
          <form
            className="top-modal top-modal--wide"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateTopic}
          >
            <div className="top-modal-head">
              <h2 className="top-modal-title">Создание темы кафедры</h2>
              <button
                type="button"
                className="top-drawer-close"
                aria-label="Закрыть"
                onClick={() => setCreateModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="top-modal-grid">
              <label className="top-modal-field">
                <span>Учебный период *</span>
                <select
                  className="top-modal-input"
                  value={createPeriodId}
                  onChange={(e) => setCreatePeriodId(e.target.value)}
                >
                  <option value="">Выберите период...</option>
                  {periods.map((period) => (
                    <option key={period.id} value={period.id}>
                      {period.name} ({period.academic_year})
                    </option>
                  ))}
                </select>
              </label>

              <label className="top-modal-field">
                <span>Научный руководитель *</span>
                <select
                  className="top-modal-input"
                  value={createSupervisorId}
                  onChange={(e) => setCreateSupervisorId(e.target.value)}
                >
                  <option value="">Выберите руководителя...</option>
                  {supervisors.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name} ({sup.loadCurrent}/{sup.loadMax})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="top-modal-field">
              <span>Название темы *</span>
              <input
                type="text"
                className="top-modal-input"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="Формулировка темы ВКР"
              />
            </label>

            <label className="top-modal-field">
              <span>Описание *</span>
              <textarea
                rows={3}
                className="top-modal-textarea"
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Краткое описание цели и задач работы"
              />
            </label>

            <div className="top-modal-grid">
              <label className="top-modal-field">
                <span>Источник темы</span>
                <select
                  className="top-modal-input"
                  value={createSource}
                  onChange={(e) =>
                    setCreateSource(e.target.value as 'teacher' | 'company')
                  }
                >
                  <option value="teacher">От научного руководителя</option>
                  <option value="company">От партнёра / компании</option>
                </select>
              </label>

              <label className="top-modal-field">
                <span>Лимит мест *</span>
                <input
                  type="number"
                  min={1}
                  className="top-modal-input"
                  value={createMaxStudents}
                  onChange={(e) => setCreateMaxStudents(e.target.value)}
                />
              </label>
            </div>

            {createSource === 'company' && (
              <label className="top-modal-field">
                <span>Компания-партнёр *</span>
                <input
                  type="text"
                  className="top-modal-input"
                  value={createCompanyName}
                  onChange={(e) => setCreateCompanyName(e.target.value)}
                  placeholder="Название организации"
                />
              </label>
            )}

            <div className="top-modal-grid">
              <label className="top-modal-field">
                <span>Направление (необязательно)</span>
                <input
                  type="text"
                  className="top-modal-input"
                  value={createProgramCode}
                  onChange={(e) => setCreateProgramCode(e.target.value)}
                  placeholder="Например, 09.03.04"
                />
              </label>

              <label className="top-modal-field">
                <span>Категория (необязательно)</span>
                <input
                  type="text"
                  className="top-modal-input"
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  placeholder="Например, Машинное обучение"
                />
              </label>
            </div>

            <label className="top-modal-checkbox">
              <input
                type="checkbox"
                checked={createIncreaseLimit}
                onChange={(e) => setCreateIncreaseLimit(e.target.checked)}
              />
              <span>Повысить лимит научного руководителя при необходимости</span>
            </label>

            {createError && (
              <div className="top-inline-error" role="alert">
                {createError}
              </div>
            )}

            <div className="top-modal-actions">
              <button
                type="button"
                className="top-drawer-close-btn"
                disabled={isCreatingTopic}
                onClick={() => setCreateModalOpen(false)}
              >
                Отмена
              </button>
              <button
                type="submit"
                className="top-drawer-reassign-btn"
                disabled={isCreatingTopic}
              >
                {isCreatingTopic ? 'Создание...' : 'Создать и опубликовать'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
