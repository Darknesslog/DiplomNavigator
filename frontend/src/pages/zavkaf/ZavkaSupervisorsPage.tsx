import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Link2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { fetchSupervisors } from '../../shared/api/supervisors';
import type { SupervisorLoad } from '../../shared/mocks/supervisors';
import './ZavkaSupervisorsPage.css';

export type StudentWorkStatusKey =
  | 'approved'
  | 'rework'
  | 'rejected'
  | 'pending'
  | 'no_data';

export type StageStateKey = 'done' | 'on_track' | 'overdue' | 'upcoming';

export interface StudentStageEntry {
  id: string;
  title: string;
  dateOrDeadline: string;
  state: StageStateKey;
  badgeText?: string;
}

export interface ZavkaStudentRow {
  id: number;
  shortName: string;
  fullName: string;
  group: string;
  directionCode: string;
  directionFull: string;
  email: string;
  topicTitle: string;
  supervisorShort: string;
  supervisorFull: string;
  stageLabel: string;
  status: StudentWorkStatusKey;
  stages: StudentStageEntry[];
}

const DEFAULT_STAGES: StudentStageEntry[] = [
  {
    id: 'st-1',
    title: 'Выбор темы',
    dateOrDeadline: '02.09.2024',
    state: 'done',
  },
  {
    id: 'st-2',
    title: 'Утверждение темы',
    dateOrDeadline: '16.09.2024',
    state: 'done',
  },
  {
    id: 'st-3',
    title: 'Первая глава',
    dateOrDeadline: '14.10.2024',
    state: 'done',
  },
  {
    id: 'st-4',
    title: 'Вторая глава',
    dateOrDeadline: 'срок 25.05.2025',
    state: 'on_track',
    badgeText: 'В СРОК',
  },
  {
    id: 'st-5',
    title: 'Третья глава',
    dateOrDeadline: 'срок 15.06.2025',
    state: 'upcoming',
  },
  {
    id: 'st-6',
    title: 'Предзащита',
    dateOrDeadline: 'срок 20.08.2025',
    state: 'upcoming',
  },
  {
    id: 'st-7',
    title: 'Защита',
    dateOrDeadline: 'срок 10.09.2025',
    state: 'upcoming',
  },
];

const INITIAL_ZAVKAF_STUDENTS: ZavkaStudentRow[] = [
  {
    id: 1,
    shortName: 'Иванова А. И.',
    fullName: 'Иванова Анна Игоревна',
    group: 'ПИ-21-1',
    directionCode: '09.03.04',
    directionFull: '09.03.04 Программная инженерия',
    email: 'a.ivanova@university.ru',
    topicTitle:
      'Разработка системы рекомендаций учебных материалов на основе анализа успеваемости и индивидуальных траекторий студентов',
    supervisorShort: 'Петрова И. В.',
    supervisorFull: 'Петрова Ирина Владимировна',
    stageLabel: 'Вторая глава',
    status: 'approved',
    stages: DEFAULT_STAGES,
  },
  {
    id: 2,
    shortName: 'Козлов Д. Э.',
    fullName: 'Козлов Дмитрий Эдуардович',
    group: 'ИС-22-1',
    directionCode: '09.03.02',
    directionFull: '09.03.02 Информационные системы и технологии',
    email: 'd.kozlov@university.ru',
    topicTitle:
      'Проектирование сервиса для автоматизации заявок и согласования тем выпускных квалификационных работ кафедры',
    supervisorShort: 'Смирнова О. Г.',
    supervisorFull: 'Смирнова Ольга Геннадьевна',
    stageLabel: 'Первая глава',
    status: 'rework',
    stages: DEFAULT_STAGES.map((s) =>
      s.id === 'st-3'
        ? { ...s, state: 'on_track', badgeText: 'В СРОК' }
        : s.id === 'st-4'
          ? { ...s, state: 'upcoming', badgeText: undefined }
          : s,
    ),
  },
  {
    id: 3,
    shortName: 'Смирнова А. М.',
    fullName: 'Смирнова Анастасия Михайловна',
    group: 'ИС-22-1',
    directionCode: '09.03.02',
    directionFull: '09.03.02 Информационные системы и технологии',
    email: 'a.smirnova@university.ru',
    topicTitle:
      'Анализ уязвимостей в распределённых системах и микросервисной архитектуре с применением автоматизированного сканирования',
    supervisorShort: 'Соколов П. Г.',
    supervisorFull: 'Соколов Павел Григорьевич',
    stageLabel: 'Выбор темы',
    status: 'rejected',
    stages: DEFAULT_STAGES.map((s) =>
      s.id === 'st-1'
        ? { ...s, state: 'on_track', badgeText: 'В СРОК' }
        : s.id === 'st-4'
          ? { ...s, state: 'upcoming', badgeText: undefined }
          : s,
    ),
  },
  {
    id: 4,
    shortName: 'Петров С. В.',
    fullName: 'Петров Сергей Викторович',
    group: 'ПИ-22-2',
    directionCode: '09.03.04',
    directionFull: '09.03.04 Программная инженерия',
    email: 's.petrov@university.ru',
    topicTitle:
      'Разработка алгоритмов машинного обучения для прогнозирования нагрузки на вычислительные узлы учебного кластера',
    supervisorShort: 'Васильев А. А.',
    supervisorFull: 'Васильев Алексей Александрович',
    stageLabel: 'Утверждение темы',
    status: 'pending',
    stages: DEFAULT_STAGES.map((s) =>
      s.id === 'st-2'
        ? { ...s, state: 'on_track', badgeText: 'В СРОК' }
        : s.id === 'st-4'
          ? { ...s, state: 'upcoming', badgeText: undefined }
          : s,
    ),
  },
  {
    id: 5,
    shortName: 'Сидоров М. П.',
    fullName: 'Сидоров Максим Павлович',
    group: 'ИВТ-21-3',
    directionCode: '09.03.04',
    directionFull: '09.03.04 Программная инженерия',
    email: 'm.sidorov@university.ru',
    topicTitle: '',
    supervisorShort: '',
    supervisorFull: '',
    stageLabel: '',
    status: 'no_data',
    stages: DEFAULT_STAGES.map((s) => ({
      ...s,
      state: 'upcoming',
      badgeText: undefined,
    })),
  },
  {
    id: 6,
    shortName: 'Фёдоров И. К.',
    fullName: 'Фёдоров Игорь Константинович',
    group: 'ПИ-21-1',
    directionCode: '09.03.04',
    directionFull: '09.03.04 Программная инженерия',
    email: 'i.fedorov@university.ru',
    topicTitle:
      'Интеграция микросервисной архитектуры в образовательный портал с поддержкой событийной шины и мониторинга метрик',
    supervisorShort: 'Петрова И. В.',
    supervisorFull: 'Петрова Ирина Владимировна',
    stageLabel: 'Третья глава',
    status: 'approved',
    stages: DEFAULT_STAGES.map((s) =>
      s.id === 'st-4'
        ? { ...s, state: 'done', badgeText: undefined }
        : s.id === 'st-5'
          ? { ...s, state: 'on_track', badgeText: 'В СРОК' }
          : s,
    ),
  },
];

const STATUS_BADGE_MAP: Record<
  StudentWorkStatusKey,
  { label: string; className: string }
> = {
  approved: {
    label: 'Тема утверждена',
    className: 'sup-badge--approved',
  },
  rework: {
    label: 'На доработке',
    className: 'sup-badge--rework',
  },
  rejected: {
    label: 'Отклонена',
    className: 'sup-badge--rejected',
  },
  pending: {
    label: 'На согласовании',
    className: 'sup-badge--pending',
  },
  no_data: {
    label: 'Нет данных',
    className: 'sup-badge--nodata',
  },
};

export interface ZavkaSupervisorsPageProps {
  students?: ZavkaStudentRow[];
  totalStudentsCount?: number;
}

export const ZavkaSupervisorsPage: React.FC<ZavkaSupervisorsPageProps> = ({
  students = INITIAL_ZAVKAF_STUDENTS,
  totalStudentsCount = 400,
}) => {
  const [activeSegment, setActiveSegment] = useState<'supervisors' | 'students'>(
    'students',
  );
  const [supervisors, setSupervisors] = useState<SupervisorLoad[]>([]);
  const [supervisorsLoading, setSupervisorsLoading] = useState(true);
  const [supervisorsError, setSupervisorsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedTopics, setExpandedTopics] = useState<Record<number, boolean>>(
    {},
  );
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(
    null,
  );
  const [currentPage, setCurrentPage] = useState<number>(50);
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSupervisors(true)
      .then((items) => {
        if (active) setSupervisors(items);
      })
      .catch((error: unknown) => {
        if (active) {
          setSupervisorsError(
            error instanceof Error
              ? error.message
              : 'Не удалось загрузить список руководителей.',
          );
        }
      })
      .finally(() => {
        if (active) setSupervisorsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const groups = useMemo(
    () => Array.from(new Set(students.map((s) => s.group))),
    [students],
  );

  const directions = useMemo(
    () => Array.from(new Set(students.map((s) => s.directionCode))),
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = students.filter((item) => {
      const matchesGroup =
        groupFilter === 'all' || item.group === groupFilter;
      const matchesDirection =
        directionFilter === 'all' || item.directionCode === directionFilter;
      const matchesSearch =
        !q ||
        item.shortName.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.topicTitle.toLowerCase().includes(q) ||
        item.supervisorShort.toLowerCase().includes(q) ||
        item.supervisorFull.toLowerCase().includes(q);

      return matchesGroup && matchesDirection && matchesSearch;
    });

    return [...list].sort((a, b) => {
      const cmp = a.shortName.localeCompare(b.shortName, 'ru');
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [students, searchQuery, groupFilter, directionFilter, sortOrder]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? null,
    [students, selectedStudentId],
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setGroupFilter('all');
    setDirectionFilter('all');
    setSortOrder('asc');
  };

  const toggleTopicExpand = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setExpandedTopics((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const pageNumbers = [1, 2, '...', 49, 50, 51, '...', 100] as const;

  return (
    <div className="sup-page">
      <div className="sup-header">
        <div>
          <h1 className="sup-title">Руководители и студенты</h1>
          <p className="sup-subtitle">
            Назначение научных руководителей и контроль этапов ВКР
          </p>
        </div>

        <button
          type="button"
          className="sup-assign-btn"
          onClick={() => setAssignModalOpen(true)}
        >
          <Link2 size={16} />
          <span>Назначить руководителя</span>
        </button>
      </div>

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
          Руководители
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
          Студенты · {totalStudentsCount}
        </button>
      </div>

      {activeSegment === 'students' ? (
        <>
          <div className="sup-filters-bar">
            <div className="sup-search-box">
              <Search size={16} className="sup-search-icon" />
              <input
                type="text"
                className="sup-search-input"
                placeholder="Например, Иванова А. И."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              aria-label="Группа"
              className="sup-select"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
            >
              <option value="all">Группа: все</option>
              {groups.map((grp) => (
                <option key={grp} value={grp}>
                  Группа: {grp}
                </option>
              ))}
            </select>

            <select
              aria-label="Направление"
              className="sup-select"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value)}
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
              className="sup-select"
              value={sortOrder}
              onChange={(e) =>
                setSortOrder(e.target.value as 'asc' | 'desc')
              }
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
                  <th>ФИО СТУДЕНТА ⇅</th>
                  <th>ГРУППА ⇅</th>
                  <th>НАПРАВЛЕНИЕ</th>
                  <th>ТЕМА ВКР ⇅</th>
                  <th>РУКОВОДИТЕЛЬ</th>
                  <th>ЭТАП ВКР</th>
                  <th>СТАТУС</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="sup-empty-cell">
                      Студенты по заданным фильтрам не найдены
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((row) => {
                    const isSelected = selectedStudentId === row.id;
                    const isExpanded = !!expandedTopics[row.id];
                    const badge = STATUS_BADGE_MAP[row.status];

                    return (
                      <tr
                        key={row.id}
                        className={`sup-row ${
                          isSelected ? 'sup-row--selected' : ''
                        }`}
                        onClick={() => setSelectedStudentId(row.id)}
                      >
                        <td className="sup-student-cell">{row.shortName}</td>
                        <td>{row.group}</td>
                        <td>{row.directionCode}</td>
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
                              <button
                                type="button"
                                className="sup-expand-btn"
                                onClick={(e) => toggleTopicExpand(e, row.id)}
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
                            </>
                          ) : (
                            <span className="sup-dash">——</span>
                          )}
                        </td>
                        <td>
                          {row.supervisorShort ? (
                            <button
                              type="button"
                              className="sup-link-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStudentId(row.id);
                              }}
                            >
                              {row.supervisorShort}
                            </button>
                          ) : (
                            <span className="sup-dash">——</span>
                          )}
                        </td>
                        <td>
                          {row.stageLabel ? (
                            row.stageLabel
                          ) : (
                            <span className="sup-dash">——</span>
                          )}
                        </td>
                        <td>
                          <span className={`sup-badge ${badge.className}`}>
                            <span className="sup-badge-dot" />
                            <span>{badge.label}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="sup-pagination-bar">
            <span className="sup-pagination-info">
              Показано {filteredStudents.length} из {totalStudentsCount} студентов
            </span>

            <nav className="sup-pagination" aria-label="Пагинация">
              <button
                type="button"
                className="sup-page-btn"
                aria-label="Предыдущая страница"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} />
              </button>

              {pageNumbers.map((num, idx) =>
                num === '...' ? (
                  <span key={`dots-${idx}`} className="sup-page-dots">
                    ...
                  </span>
                ) : (
                  <button
                    key={num}
                    type="button"
                    className={`sup-page-btn ${
                      currentPage === num ? 'sup-page-btn--active' : ''
                    }`}
                    onClick={() => setCurrentPage(num)}
                  >
                    {num}
                  </button>
                ),
              )}

              <button
                type="button"
                className="sup-page-btn"
                aria-label="Следующая страница"
                onClick={() => setCurrentPage((p) => Math.min(100, p + 1))}
              >
                <ChevronRight size={15} />
              </button>
            </nav>
          </div>
        </>
      ) : (
        <div className="sup-table-wrap">
          <table className="sup-table">
            <thead>
              <tr>
                <th>НАУЧНЫЙ РУКОВОДИТЕЛЬ</th>
                <th>КАФЕДРА</th>
                <th>НАГРУЗКА</th>
                <th>СТАТУС</th>
              </tr>
            </thead>
            <tbody>
              {supervisorsLoading ? (
                <tr>
                  <td colSpan={4} className="sup-empty-cell">Загрузка руководителей...</td>
                </tr>
              ) : supervisorsError ? (
                <tr>
                  <td colSpan={4} className="sup-empty-cell">{supervisorsError}</td>
                </tr>
              ) : supervisors.length === 0 ? (
                <tr>
                  <td colSpan={4} className="sup-empty-cell">Руководители не найдены</td>
                </tr>
              ) : (
                supervisors.map((supervisor) => (
                  <tr key={supervisor.id} className="sup-row">
                    <td className="sup-student-cell">{supervisor.name}</td>
                    <td>{supervisor.degree}</td>
                    <td>{supervisor.loadCurrent} / {supervisor.loadMax}</td>
                    <td>{supervisor.statusText}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
                    <dt>Направление</dt>
                    <dd className="sup-drawer-val-bold">
                      {selectedStudent.directionFull}
                    </dd>
                  </div>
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
                    {selectedStudent.topicTitle || 'Тема ещё не выбрана'}
                  </div>
                </div>
              </section>

              <section className="sup-drawer-section sup-drawer-section--bordered">
                <h3 className="sup-drawer-section-title">ЭТАПЫ ВКР</h3>

                <div className="sup-legend">
                  <span className="sup-legend-item">
                    <span className="sup-dot sup-dot--done" />
                    <span>Завершён</span>
                  </span>
                  <span className="sup-legend-item">
                    <span className="sup-dot sup-dot--on_track" />
                    <span>Текущий · в срок</span>
                  </span>
                  <span className="sup-legend-item">
                    <span className="sup-dot sup-dot--overdue" />
                    <span>Текущий · просрочен</span>
                  </span>
                  <span className="sup-legend-item">
                    <span className="sup-dot sup-dot--upcoming" />
                    <span>Ожидает</span>
                  </span>
                </div>

                <ol className="sup-stages-list">
                  {selectedStudent.stages.map((st, index) => {
                    const isLast = index === selectedStudent.stages.length - 1;
                    return (
                      <li
                        key={st.id}
                        className={`sup-stage-item ${
                          isLast ? 'sup-stage-item--last' : ''
                        }`}
                      >
                        <span
                          className={`sup-stage-marker sup-stage-marker--${st.state}`}
                        />
                        <div className="sup-stage-body">
                          <div className="sup-stage-title-row">
                            <span
                              className={`sup-stage-title ${
                                st.state === 'upcoming'
                                  ? 'sup-stage-title--upcoming'
                                  : ''
                              }`}
                            >
                              {st.title}
                            </span>
                            {st.badgeText && (
                              <span className="sup-ontrack-tag">
                                {st.badgeText}
                              </span>
                            )}
                          </div>
                          <div className="sup-stage-date">
                            {st.dateOrDeadline}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>

            <div className="sup-drawer-footer">
              <button
                type="button"
                className="sup-drawer-close-btn"
                onClick={() => setSelectedStudentId(null)}
              >
                Закрыть
              </button>
              <button
                type="button"
                className="sup-drawer-reassign-btn"
                onClick={() => {
                  setSelectedStudentId(null);
                  setAssignModalOpen(true);
                }}
              >
                Изменить назначение
              </button>
            </div>
          </aside>
        </div>
      )}

      {assignModalOpen && (
        <div
          className="sup-modal-backdrop"
          onClick={() => setAssignModalOpen(false)}
        >
          <div className="sup-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sup-modal-head">
              <h2 className="sup-modal-title">Назначение научного руководителя</h2>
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
              Выберите студента и руководителя для закрепления темы ВКР.
            </p>
            <div className="sup-modal-actions">
              <button
                type="button"
                className="sup-drawer-close-btn"
                onClick={() => setAssignModalOpen(false)}
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};