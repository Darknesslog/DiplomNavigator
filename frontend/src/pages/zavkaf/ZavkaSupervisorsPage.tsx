import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  Link2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  fetchSupervisors,
  type SupervisorLoad,
} from '../../shared/api/supervisors';
import {
  cancelAssignment,
  createManualAssignment,
  fetchAssignmentProgressHistory,
  fetchDepartmentAttention,
  fetchDepartmentStudents,
  fetchDepartmentTopics,
  revokeAssignmentAdmission,
  updateSupervisorLimit,
  type DepartmentTopicResponse,
  type DepartmentUserResponse,
  type ProgressHistoryEntry,
} from '../../shared/api/department';
import {
  buildPageTokens,
  formatDateTimeRu,
  formatShortName,
  formatUserFullName,
  getStageLabelRu,
} from './zavkafHelpers';
import './ZavkaSupervisorsPage.css';

interface MergedStudentRow {
  studentId: number;
  shortName: string;
  fullName: string;
  group: string;
  departmentName: string;
  email: string;
  recordBookNumber: string | null;
  admissionYear: number | null;
  topicTitle: string | null;
  supervisorId: number | null;
  supervisorShort: string | null;
  supervisorFull: string | null;
  stageLabel: string | null;
  progressPercent: number | null;
  isAssigned: boolean;
  assignmentId: number | null;
}

const PAGE_SIZE = 10;

export const ZavkaSupervisorsPage: React.FC = () => {
  const [activeSegment, setActiveSegment] = useState<'supervisors' | 'students'>(
    'supervisors',
  );
  const [supervisors, setSupervisors] = useState<SupervisorLoad[]>([]);
  const [departmentStudents, setDepartmentStudents] = useState<
    DepartmentUserResponse[]
  >([]);
  const [topics, setTopics] = useState<DepartmentTopicResponse[]>([]);
  const [assignmentIdsByStudent, setAssignmentIdsByStudent] = useState<
    Record<number, number>
  >({});

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState<
    'all' | 'assigned' | 'unassigned'
  >('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>(
    {},
  );
  const [expandedSupervisors, setExpandedSupervisors] = useState<
    Record<number, boolean>
  >({});
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(
    null,
  );
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Limit edit modal
  const [editingSupervisor, setEditingSupervisor] =
    useState<SupervisorLoad | null>(null);
  const [limitInput, setLimitInput] = useState('');
  const [limitError, setLimitError] = useState<string | null>(null);
  const [isSavingLimit, setIsSavingLimit] = useState(false);

  // Manual assignment modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignStudentId, setAssignStudentId] = useState<string>('');
  const [assignTopicId, setAssignTopicId] = useState<string>('');
  const [assignComment, setAssignComment] = useState('');
  const [assignIncreaseLimit, setAssignIncreaseLimit] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  // Student drawer progress history & actions
  const [progressHistory, setProgressHistory] = useState<
    ProgressHistoryEntry[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [actionComment, setActionComment] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  const fetchAllData = useCallback(async () => {
    const [supRes, studRes, topicsRes, attentionRes] = await Promise.allSettled([
      fetchSupervisors(true),
      fetchDepartmentStudents(),
      fetchDepartmentTopics(),
      fetchDepartmentAttention(true),
    ]);
    return { supRes, studRes, topicsRes, attentionRes };
  }, []);

  const applyAllData = useCallback(
    (payload: Awaited<ReturnType<typeof fetchAllData>>) => {
      const errors: string[] = [];

      if (payload.supRes.status === 'fulfilled') {
        setSupervisors(payload.supRes.value);
      } else {
        errors.push(
          payload.supRes.reason instanceof Error
            ? payload.supRes.reason.message
            : 'Не удалось загрузить руководителей.',
        );
      }

      if (payload.studRes.status === 'fulfilled') {
        setDepartmentStudents(payload.studRes.value);
      } else {
        errors.push(
          payload.studRes.reason instanceof Error
            ? payload.studRes.reason.message
            : 'Не удалось загрузить студентов.',
        );
      }

      if (payload.topicsRes.status === 'fulfilled') {
        setTopics(payload.topicsRes.value);
      } else {
        errors.push(
          payload.topicsRes.reason instanceof Error
            ? payload.topicsRes.reason.message
            : 'Не удалось загрузить темы кафедры.',
        );
      }

      if (payload.attentionRes.status === 'fulfilled') {
        const nextMap: Record<number, number> = {};
        for (const signal of payload.attentionRes.value) {
          if (!nextMap[signal.student_id]) {
            nextMap[signal.student_id] = signal.assignment_id;
          }
        }
        setAssignmentIdsByStudent((prev) => ({ ...prev, ...nextMap }));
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

  const supervisorNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const sup of supervisors) {
      map.set(sup.id, sup.name);
    }
    return map;
  }, [supervisors]);

  const mergedStudents = useMemo<MergedStudentRow[]>(() => {
    const assignedByStudentId = new Map<
      number,
      {
        supervisorId: number;
        supervisorFull: string;
        topicTitle: string;
        progressPercent: number;
        stageLabel: string;
        fullName: string;
        group: string;
      }
    >();

    for (const sup of supervisors) {
      for (const st of sup.students) {
        assignedByStudentId.set(st.id, {
          supervisorId: sup.id,
          supervisorFull: sup.name,
          topicTitle: st.topic,
          progressPercent: st.progress,
          stageLabel: st.stage,
          fullName: st.name,
          group: st.group,
        });
      }
    }

    const rows: MergedStudentRow[] = [];
    const seen = new Set<number>();

    for (const user of departmentStudents) {
      if (user.student_id === null) continue;
      seen.add(user.student_id);
      const fullName = formatUserFullName(user);
      const assigned = assignedByStudentId.get(user.student_id);

      rows.push({
        studentId: user.student_id,
        shortName: formatShortName(fullName),
        fullName,
        group: user.group_name || assigned?.group || '—',
        departmentName: user.department_name || '—',
        email: user.email,
        recordBookNumber: user.record_book_number,
        admissionYear: user.admission_year,
        topicTitle: assigned?.topicTitle ?? null,
        supervisorId: assigned?.supervisorId ?? null,
        supervisorShort: assigned
          ? formatShortName(assigned.supervisorFull)
          : null,
        supervisorFull: assigned?.supervisorFull ?? null,
        stageLabel: assigned?.stageLabel ?? null,
        progressPercent: assigned?.progressPercent ?? null,
        isAssigned: Boolean(assigned),
        assignmentId: assignmentIdsByStudent[user.student_id] ?? null,
      });
    }

    for (const [studentId, assigned] of assignedByStudentId.entries()) {
      if (seen.has(studentId)) continue;
      rows.push({
        studentId,
        shortName: formatShortName(assigned.fullName),
        fullName: assigned.fullName,
        group: assigned.group,
        departmentName: '—',
        email: '',
        recordBookNumber: null,
        admissionYear: null,
        topicTitle: assigned.topicTitle,
        supervisorId: assigned.supervisorId,
        supervisorShort: formatShortName(assigned.supervisorFull),
        supervisorFull: assigned.supervisorFull,
        stageLabel: assigned.stageLabel,
        progressPercent: assigned.progressPercent,
        isAssigned: true,
        assignmentId: assignmentIdsByStudent[studentId] ?? null,
      });
    }

    return rows;
  }, [departmentStudents, supervisors, assignmentIdsByStudent]);

  const groups = useMemo(
    () =>
      Array.from(
        new Set(mergedStudents.map((s) => s.group).filter((g) => g && g !== '—')),
      ).sort(),
    [mergedStudents],
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = mergedStudents.filter((item) => {
      const matchesGroup = groupFilter === 'all' || item.group === groupFilter;
      const matchesAssign =
        assignmentFilter === 'all' ||
        (assignmentFilter === 'assigned' && item.isAssigned) ||
        (assignmentFilter === 'unassigned' && !item.isAssigned);
      const matchesSearch =
        !q ||
        item.shortName.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.topicTitle?.toLowerCase().includes(q) ?? false) ||
        (item.supervisorShort?.toLowerCase().includes(q) ?? false) ||
        (item.supervisorFull?.toLowerCase().includes(q) ?? false);

      return matchesGroup && matchesAssign && matchesSearch;
    });

    return [...list].sort((a, b) => {
      const cmp = a.fullName.localeCompare(b.fullName, 'ru');
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [mergedStudents, searchQuery, groupFilter, assignmentFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  const pageTokens = useMemo(
    () => buildPageTokens(safePage, totalPages),
    [safePage, totalPages],
  );

  const selectedStudent = useMemo(
    () => mergedStudents.find((s) => s.studentId === selectedStudentId) ?? null,
    [mergedStudents, selectedStudentId],
  );

  const openTopicsForAssignment = useMemo(
    () =>
      topics.filter(
        (topic) => topic.status === 'published' && topic.available_places > 0,
      ),
    [topics],
  );

  const selectedAssignmentId = selectedStudent?.assignmentId ?? null;

  useEffect(() => {
    if (!selectedAssignmentId) return;
    let active = true;

    void fetchAssignmentProgressHistory(selectedAssignmentId)
      .then((entries) => {
        if (active) {
          setProgressHistory(entries);
          setHistoryError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHistoryError(
            error instanceof Error
              ? error.message
              : 'Не удалось загрузить историю прогресса.',
          );
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedAssignmentId]);

  const handleOpenStudentDrawer = (studentId: number) => {
    const row = mergedStudents.find((item) => item.studentId === studentId);
    setSelectedStudentId(studentId);
    setProgressHistory([]);
    setHistoryError(null);
    setHistoryLoading(Boolean(row?.assignmentId));
    setActionComment('');
    setActionError(null);
    setActionSuccess(null);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setGroupFilter('all');
    setAssignmentFilter('all');
    setSortOrder('asc');
    setCurrentPage(1);
  };

  const toggleTopicExpand = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setExpandedTopics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSupervisorExpand = (id: number) => {
    setExpandedSupervisors((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openLimitModal = (supervisor: SupervisorLoad) => {
    setEditingSupervisor(supervisor);
    setLimitInput(String(supervisor.loadMax));
    setLimitError(null);
  };

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSupervisor) return;
    const parsed = Number(limitInput);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setLimitError('Укажите целое число не меньше 1.');
      return;
    }

    setIsSavingLimit(true);
    setLimitError(null);
    try {
      await updateSupervisorLimit(editingSupervisor.id, parsed);
      await reloadAllData();
      setEditingSupervisor(null);
    } catch (error: unknown) {
      setLimitError(
        error instanceof Error
          ? error.message
          : 'Не удалось обновить лимит руководителя.',
      );
    } finally {
      setIsSavingLimit(false);
    }
  };

  const openAssignModal = (preselectedStudentId?: number) => {
    setAssignStudentId(
      preselectedStudentId ? String(preselectedStudentId) : '',
    );
    setAssignTopicId('');
    setAssignComment('');
    setAssignIncreaseLimit(false);
    setAssignError(null);
    setAssignModalOpen(true);
  };

  const handleSubmitManualAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const studentId = Number(assignStudentId);
    const topicId = Number(assignTopicId);
    const comment = assignComment.trim();

    if (!studentId) {
      setAssignError('Выберите студента.');
      return;
    }
    if (!topicId) {
      setAssignError('Выберите свободную опубликованную тему.');
      return;
    }
    if (!comment) {
      setAssignError('Укажите основание/комментарий назначения.');
      return;
    }

    setIsSubmittingAssign(true);
    setAssignError(null);
    try {
      const created = await createManualAssignment({
        student_id: studentId,
        topic_id: topicId,
        comment,
        increase_supervisor_limit: assignIncreaseLimit,
      });
      setAssignmentIdsByStudent((prev) => ({
        ...prev,
        [created.student_id]: created.id,
      }));
      await reloadAllData();
      setAssignModalOpen(false);
    } catch (error: unknown) {
      setAssignError(
        error instanceof Error
          ? error.message
          : 'Не удалось выполнить ручное назначение.',
      );
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  const handleAssignmentAction = async (mode: 'cancel' | 'revoke') => {
    if (!selectedStudent?.assignmentId) return;
    const trimmed = actionComment.trim();
    if (!trimmed) {
      setActionError('Укажите обязательный комментарий к действию.');
      return;
    }

    setIsSubmittingAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (mode === 'cancel') {
        await cancelAssignment(selectedStudent.assignmentId, trimmed);
        setActionSuccess('Закрепление темы отменено.');
        setAssignmentIdsByStudent((prev) => {
          const copy = { ...prev };
          delete copy[selectedStudent.studentId];
          return copy;
        });
      } else {
        await revokeAssignmentAdmission(selectedStudent.assignmentId, trimmed);
        setActionSuccess('Допуск к защите отозван.');
      }
      setActionComment('');
      await reloadAllData();
      if (mode === 'revoke') {
        const refreshedHistory = await fetchAssignmentProgressHistory(
          selectedStudent.assignmentId,
        );
        setProgressHistory(refreshedHistory);
      }
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : 'Не удалось выполнить операцию.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  };

  return (
    <div className="sup-page">
      <div className="sup-header">
        <div>
          <h1 className="sup-title">Руководители и студенты</h1>
          <p className="sup-subtitle">
            Нагрузка научных руководителей, лимиты, закрепления и этапы ВКР
          </p>
        </div>

        <button
          type="button"
          className="sup-assign-btn"
          onClick={() => openAssignModal()}
        >
          <Link2 size={16} />
          <span>Назначить на тему</span>
        </button>
      </div>

      {loadError && (
        <div className="sup-error-banner" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="sup-retry-btn"
            onClick={() => void handleRetry()}
          >
            Повторить
          </button>
        </div>
      )}

      <div className="sup-segmented" role="tablist" aria-label="Раздел">
        <button
          type="button"
          role="tab"
          aria-selected={activeSegment === 'supervisors'}
          className={`sup-seg-btn ${
            activeSegment === 'supervisors' ? 'sup-seg-btn--active' : ''
          }`}
          onClick={() => setActiveSegment('supervisors')}
        >
          Руководители · {supervisors.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSegment === 'students'}
          className={`sup-seg-btn ${
            activeSegment === 'students' ? 'sup-seg-btn--active' : ''
          }`}
          onClick={() => setActiveSegment('students')}
        >
          Студенты · {mergedStudents.length}
        </button>
      </div>

      {activeSegment === 'supervisors' ? (
        <div className="sup-table-wrap">
          <table className="sup-table">
            <thead>
              <tr>
                <th>НАУЧНЫЙ РУКОВОДИТЕЛЬ</th>
                <th>КАФЕДРА</th>
                <th>НАГРУЗКА (АКТ. / ЛИМИТ)</th>
                <th>ПЛАНОВАЯ</th>
                <th>СТАТУС</th>
                <th>ДЕЙСТВИЯ</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="sup-empty-cell">
                    Загрузка руководителей...
                  </td>
                </tr>
              ) : supervisors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="sup-empty-cell">
                    Руководители кафедры не найдены
                  </td>
                </tr>
              ) : (
                supervisors.map((supervisor) => {
                  const isExpanded = Boolean(expandedSupervisors[supervisor.id]);
                  return (
                    <React.Fragment key={supervisor.id}>
                      <tr className="sup-row">
                        <td className="sup-student-cell">
                          <div>{supervisor.name}</div>
                          {supervisor.email && (
                            <div className="sup-sub-email">{supervisor.email}</div>
                          )}
                        </td>
                        <td>{supervisor.degree}</td>
                        <td>
                          <strong>
                            {supervisor.loadCurrent} / {supervisor.loadMax}
                          </strong>
                          <span className="sup-sub-note">
                            {' '}
                            (свободно: {supervisor.availablePlaces})
                          </span>
                        </td>
                        <td>
                          <span>{supervisor.plannedLoad}</span>
                          {supervisor.plannedOverLimit && (
                            <span className="sup-badge sup-badge--rework sup-badge--inline">
                              Превышает лимит
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`sup-badge ${
                              supervisor.loadCurrent >= supervisor.loadMax
                                ? 'sup-badge--rework'
                                : 'sup-badge--approved'
                            }`}
                          >
                            <span className="sup-badge-dot" />
                            <span>{supervisor.statusText}</span>
                          </span>
                        </td>
                        <td>
                          <div className="sup-row-actions">
                            <button
                              type="button"
                              className="sup-action-btn"
                              onClick={() => openLimitModal(supervisor)}
                            >
                              <Edit3 size={14} />
                              <span>Лимит</span>
                            </button>
                            <button
                              type="button"
                              className="sup-action-btn"
                              onClick={() => toggleSupervisorExpand(supervisor.id)}
                            >
                              <span>
                                Студенты ({supervisor.students.length})
                              </span>
                              {isExpanded ? (
                                <ChevronUp size={14} />
                              ) : (
                                <ChevronDown size={14} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="sup-expanded-row">
                          <td colSpan={6}>
                            {supervisor.students.length === 0 ? (
                              <div className="sup-expanded-empty">
                                Активных закреплённых студентов нет
                              </div>
                            ) : (
                              <div className="sup-nested-list">
                                {supervisor.students.map((st) => (
                                  <div
                                    key={st.id}
                                    className="sup-nested-student"
                                    onClick={() => handleOpenStudentDrawer(st.id)}
                                  >
                                    <div>
                                      <strong>{st.name}</strong> · {st.group}
                                      <div className="sup-nested-topic">
                                        {st.topic}
                                      </div>
                                    </div>
                                    <div className="sup-nested-meta">
                                      <span>{st.stage}</span>
                                      <strong>{Math.round(st.progress)}%</strong>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="sup-filters-bar">
            <div className="sup-search-box">
              <Search size={16} className="sup-search-icon" />
              <input
                type="text"
                className="sup-search-input"
                placeholder="Поиск по студенту, группе, руководителю или теме"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            <select
              aria-label="Группа"
              className="sup-select"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">Группа: все</option>
              {groups.map((grp) => (
                <option key={grp} value={grp}>
                  Группа: {grp}
                </option>
              ))}
            </select>

            <select
              aria-label="Статус закрепления"
              className="sup-select"
              value={assignmentFilter}
              onChange={(e) => {
                setAssignmentFilter(
                  e.target.value as 'all' | 'assigned' | 'unassigned',
                );
                setCurrentPage(1);
              }}
            >
              <option value="all">Закрепление: все</option>
              <option value="assigned">Закреплены за темой</option>
              <option value="unassigned">Без закреплённой темы</option>
            </select>

            <select
              aria-label="Сортировка"
              className="sup-select"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
            >
              <option value="asc">Сортировка: от А до Я</option>
              <option value="desc">Сортировка: от Я до А</option>
            </select>

            <button
              type="button"
              className="sup-reset-btn"
              onClick={handleResetFilters}
            >
              <RotateCcw size={15} />
              <span>Сбросить фильтры</span>
            </button>
          </div>

          <div className="sup-table-wrap">
            <table className="sup-table">
              <thead>
                <tr>
                  <th>ФИО СТУДЕНТА</th>
                  <th>ГРУППА</th>
                  <th>ТЕМА ВКР</th>
                  <th>РУКОВОДИТЕЛЬ</th>
                  <th>ЭТАП И ПРОГРЕСС</th>
                  <th>СТАТУС</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="sup-empty-cell">
                      Загрузка студентов...
                    </td>
                  </tr>
                ) : paginatedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="sup-empty-cell">
                      {mergedStudents.length === 0
                        ? 'Студенты кафедры не найдены'
                        : 'Студенты по заданным фильтрам не найдены'}
                    </td>
                  </tr>
                ) : (
                  paginatedStudents.map((row) => {
                    const isSelected = selectedStudentId === row.studentId;
                    const isExpanded = Boolean(expandedTopics[row.studentId]);

                    return (
                      <tr
                        key={row.studentId}
                        className={`sup-row ${
                          isSelected ? 'sup-row--selected' : ''
                        }`}
                        onClick={() => handleOpenStudentDrawer(row.studentId)}
                      >
                        <td className="sup-student-cell">{row.shortName}</td>
                        <td>{row.group}</td>
                        <td className="sup-topic-cell">
                          {row.topicTitle ? (
                            <>
                              <div
                                className={
                                  isExpanded
                                    ? 'sup-topic-text sup-topic-text--expanded'
                                    : 'sup-topic-text'
                                }
                              >
                                {row.topicTitle}
                              </div>
                              {row.topicTitle.length > 56 && (
                                <button
                                  type="button"
                                  className="sup-expand-btn"
                                  onClick={(e) =>
                                    toggleTopicExpand(e, row.studentId)
                                  }
                                >
                                  <span>
                                    {isExpanded ? 'Свернуть' : 'Развернуть'}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp size={13} />
                                  ) : (
                                    <ChevronDown size={13} />
                                  )}
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="sup-dash">—</span>
                          )}
                        </td>
                        <td>
                          {row.supervisorShort ? (
                            <button
                              type="button"
                              className="sup-link-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenStudentDrawer(row.studentId);
                              }}
                            >
                              {row.supervisorShort}
                            </button>
                          ) : (
                            <span className="sup-dash">—</span>
                          )}
                        </td>
                        <td>
                          {row.stageLabel ? (
                            <span>
                              {row.stageLabel} ·{' '}
                              <strong>
                                {Math.round(row.progressPercent ?? 0)}%
                              </strong>
                            </span>
                          ) : (
                            <span className="sup-dash">—</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`sup-badge ${
                              row.isAssigned
                                ? 'sup-badge--approved'
                                : 'sup-badge--nodata'
                            }`}
                          >
                            <span className="sup-badge-dot" />
                            <span>
                              {row.isAssigned ? 'Тема закреплена' : 'Без темы'}
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredStudents.length > 0 && (
            <div className="sup-pagination-bar">
              <span className="sup-pagination-info">
                Показано {paginatedStudents.length} из {filteredStudents.length}{' '}
                студентов
              </span>

              {totalPages > 1 && (
                <nav className="sup-pagination" aria-label="Пагинация">
                  <button
                    type="button"
                    className="sup-page-btn"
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
                        className={`sup-page-btn ${
                          safePage === token ? 'sup-page-btn--active' : ''
                        }`}
                        onClick={() => setCurrentPage(token)}
                      >
                        {token}
                      </button>
                    ) : (
                      <span key={`${token}-${idx}`} className="sup-page-dots">
                        ...
                      </span>
                    ),
                  )}

                  <button
                    type="button"
                    className="sup-page-btn"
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
        </>
      )}

      {selectedStudent && (
        <div
          className="sup-drawer-backdrop"
          onClick={() => setSelectedStudentId(null)}
        >
          <aside
            className="sup-drawer"
            aria-label="Карточка студента"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sup-drawer-header">
              <h2 className="sup-drawer-title">Карточка студента</h2>
              <button
                type="button"
                className="sup-drawer-close"
                aria-label="Закрыть карточку"
                onClick={() => setSelectedStudentId(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="sup-drawer-body">
              <section className="sup-drawer-section">
                <h3 className="sup-drawer-section-title">ЛИЧНЫЕ ДАННЫЕ</h3>
                <dl className="sup-drawer-dl">
                  <div className="sup-drawer-row">
                    <dt>ФИО</dt>
                    <dd className="sup-drawer-val-bold">
                      {selectedStudent.fullName}
                    </dd>
                  </div>
                  <div className="sup-drawer-row">
                    <dt>Группа</dt>
                    <dd className="sup-drawer-val-bold">
                      {selectedStudent.group}
                    </dd>
                  </div>
                  <div className="sup-drawer-row">
                    <dt>Кафедра</dt>
                    <dd className="sup-drawer-val-bold">
                      {selectedStudent.departmentName}
                    </dd>
                  </div>
                  {selectedStudent.recordBookNumber && (
                    <div className="sup-drawer-row">
                      <dt>Зачётная книжка</dt>
                      <dd>{selectedStudent.recordBookNumber}</dd>
                    </div>
                  )}
                  {selectedStudent.email && (
                    <div className="sup-drawer-row">
                      <dt>Email</dt>
                      <dd>
                        <a
                          href={`mailto:${selectedStudent.email}`}
                          className="sup-drawer-email"
                        >
                          {selectedStudent.email}
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              <section className="sup-drawer-section sup-drawer-section--bordered">
                <h3 className="sup-drawer-section-title">
                  РУКОВОДИТЕЛЬ И ТЕМА
                </h3>

                <div className="sup-drawer-subblock">
                  <div className="sup-drawer-muted">Научный руководитель</div>
                  <div className="sup-drawer-supervisor-name">
                    {selectedStudent.supervisorFull || 'Не назначен'}
                  </div>
                </div>

                <div className="sup-drawer-topic-box">
                  <div className="sup-drawer-muted">Тема ВКР</div>
                  <div className="sup-drawer-topic-title">
                    {selectedStudent.topicTitle || 'Тема ещё не закреплена'}
                  </div>
                </div>

                {selectedStudent.isAssigned && (
                  <div className="sup-drawer-subblock">
                    <div className="sup-drawer-muted">Текущий этап и прогресс</div>
                    <div className="sup-drawer-val-bold">
                      {selectedStudent.stageLabel || '—'} ·{' '}
                      {Math.round(selectedStudent.progressPercent ?? 0)}%
                    </div>
                  </div>
                )}
              </section>

              <section className="sup-drawer-section sup-drawer-section--bordered">
                <h3 className="sup-drawer-section-title">ИСТОРИЯ ПРОГРЕССА</h3>

                {!selectedStudent.isAssigned ? (
                  <p className="sup-drawer-muted">
                    У студента нет активного закрепления темы.
                  </p>
                ) : !selectedStudent.assignmentId ? (
                  <p className="sup-drawer-muted">
                    Активный этап: {selectedStudent.stageLabel || '—'} (
                    {Math.round(selectedStudent.progressPercent ?? 0)}%).
                    Детальный журнал изменений доступен для закреплений с
                    идентификатором назначения.
                  </p>
                ) : historyLoading ? (
                  <p className="sup-drawer-muted">Загрузка истории прогресса...</p>
                ) : historyError ? (
                  <div className="sup-inline-error" role="alert">
                    {historyError}
                  </div>
                ) : progressHistory.length === 0 ? (
                  <p className="sup-drawer-muted">
                    Записей в журнале изменений прогресса пока нет.
                  </p>
                ) : (
                  <ol className="sup-stages-list">
                    {progressHistory.map((entry, index) => {
                      const isLast = index === progressHistory.length - 1;
                      return (
                        <li
                          key={`${entry.changed_at}-${index}`}
                          className={`sup-stage-item ${
                            isLast ? 'sup-stage-item--last' : ''
                          }`}
                        >
                          <span className="sup-stage-marker sup-stage-marker--done" />
                          <div className="sup-stage-body">
                            <div className="sup-stage-title-row">
                              <span className="sup-stage-title">
                                {getStageLabelRu(entry.current_stage)} ·{' '}
                                {entry.progress_percent}%
                              </span>
                            </div>
                            <div className="sup-stage-date">
                              {formatDateTimeRu(entry.changed_at)}
                              {entry.comment ? ` · ${entry.comment}` : ''}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              {selectedStudent.isAssigned && selectedStudent.assignmentId && (
                <section className="sup-drawer-section sup-drawer-section--bordered">
                  <h3 className="sup-drawer-section-title">
                    УПРАВЛЕНИЕ ЗАКРЕПЛЕНИЕМ
                  </h3>
                  <textarea
                    rows={3}
                    className="sup-modal-textarea"
                    placeholder="Обязательный комментарий к отзыву допуска или отмене закрепления..."
                    value={actionComment}
                    onChange={(e) => setActionComment(e.target.value)}
                  />
                  {actionError && (
                    <div className="sup-inline-error" role="alert">
                      {actionError}
                    </div>
                  )}
                  {actionSuccess && (
                    <div className="sup-inline-success">{actionSuccess}</div>
                  )}
                  <div className="sup-drawer-action-row">
                    <button
                      type="button"
                      className="sup-action-btn"
                      disabled={isSubmittingAction}
                      onClick={() => void handleAssignmentAction('revoke')}
                    >
                      Отозвать допуск
                    </button>
                    <button
                      type="button"
                      className="sup-danger-btn"
                      disabled={isSubmittingAction}
                      onClick={() => void handleAssignmentAction('cancel')}
                    >
                      Отменить закрепление
                    </button>
                  </div>
                </section>
              )}
            </div>

            <div className="sup-drawer-footer">
              <button
                type="button"
                className="sup-drawer-close-btn"
                onClick={() => setSelectedStudentId(null)}
              >
                Закрыть
              </button>
              {!selectedStudent.isAssigned && (
                <button
                  type="button"
                  className="sup-drawer-reassign-btn"
                  onClick={() => {
                    const id = selectedStudent.studentId;
                    setSelectedStudentId(null);
                    openAssignModal(id);
                  }}
                >
                  Назначить на свободную тему
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {editingSupervisor && (
        <div
          className="sup-modal-backdrop"
          onClick={() => setEditingSupervisor(null)}
        >
          <form
            className="sup-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveLimit}
          >
            <div className="sup-modal-head">
              <h2 className="sup-modal-title">Изменение лимита нагрузки</h2>
              <button
                type="button"
                className="sup-drawer-close"
                aria-label="Закрыть"
                onClick={() => setEditingSupervisor(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="sup-modal-text">
              {editingSupervisor.name} · текущая активная нагрузка:{' '}
              <strong>{editingSupervisor.loadCurrent}</strong>
            </p>
            <label className="sup-modal-field">
              <span>Максимальное число студентов</span>
              <input
                type="number"
                min={1}
                className="sup-modal-input"
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
              />
            </label>
            {limitError && (
              <div className="sup-inline-error" role="alert">
                {limitError}
              </div>
            )}
            <div className="sup-modal-actions">
              <button
                type="button"
                className="sup-drawer-close-btn"
                disabled={isSavingLimit}
                onClick={() => setEditingSupervisor(null)}
              >
                Отмена
              </button>
              <button
                type="submit"
                className="sup-drawer-reassign-btn"
                disabled={isSavingLimit}
              >
                {isSavingLimit ? 'Сохранение...' : 'Сохранить'}
              </button>
            </div>
          </form>
        </div>
      )}

      {assignModalOpen && (
        <div
          className="sup-modal-backdrop"
          onClick={() => setAssignModalOpen(false)}
        >
          <form
            className="sup-modal sup-modal--wide"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitManualAssignment}
          >
            <div className="sup-modal-head">
              <h2 className="sup-modal-title">Ручное назначение на тему</h2>
              <button
                type="button"
                className="sup-drawer-close"
                aria-label="Закрыть"
                onClick={() => setAssignModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="sup-modal-text">
              Выберите студента кафедры и свободную опубликованную тему ВКР.
            </p>

            <label className="sup-modal-field">
              <span>Студент *</span>
              <select
                className="sup-modal-input"
                value={assignStudentId}
                onChange={(e) => setAssignStudentId(e.target.value)}
              >
                <option value="">Выберите студента...</option>
                {mergedStudents.map((st) => (
                  <option key={st.studentId} value={st.studentId}>
                    {st.fullName} ({st.group})
                    {st.isAssigned ? ' — уже закреплён' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="sup-modal-field">
              <span>Свободная опубликованная тема *</span>
              <select
                className="sup-modal-input"
                value={assignTopicId}
                onChange={(e) => setAssignTopicId(e.target.value)}
              >
                <option value="">Выберите тему...</option>
                {openTopicsForAssignment.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.title} —{' '}
                    {supervisorNameById.get(topic.supervisor_id) ??
                      `Руководитель #${topic.supervisor_id}`}{' '}
                    (мест: {topic.available_places}/{topic.max_students})
                  </option>
                ))}
              </select>
            </label>

            <label className="sup-modal-field">
              <span>Комментарий / основание назначения *</span>
              <textarea
                rows={3}
                className="sup-modal-textarea"
                placeholder="Например, распределение решением заведующего кафедрой"
                value={assignComment}
                onChange={(e) => setAssignComment(e.target.value)}
              />
            </label>

            <label className="sup-modal-checkbox">
              <input
                type="checkbox"
                checked={assignIncreaseLimit}
                onChange={(e) => setAssignIncreaseLimit(e.target.checked)}
              />
              <span>
                Повысить лимит научного руководителя при необходимости
              </span>
            </label>

            {assignError && (
              <div className="sup-inline-error" role="alert">
                {assignError}
              </div>
            )}

            <div className="sup-modal-actions">
              <button
                type="button"
                className="sup-drawer-close-btn"
                disabled={isSubmittingAssign}
                onClick={() => setAssignModalOpen(false)}
              >
                Отмена
              </button>
              <button
                type="submit"
                className="sup-drawer-reassign-btn"
                disabled={isSubmittingAssign}
              >
                {isSubmittingAssign ? 'Назначение...' : 'Назначить'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
