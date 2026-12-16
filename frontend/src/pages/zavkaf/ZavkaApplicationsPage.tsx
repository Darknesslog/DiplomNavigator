import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
} from 'lucide-react';
import './ZavkaApplicationsPage.css';

export type ApplicationStatusKey =
  | 'approved'
  | 'rework'
  | 'rejected'
  | 'pending'
  | 'no_data';

export interface ZavkaApplicationItem {
  id: number;
  numberCode: string;
  studentId: number;
  studentName: string;
  studentFullName: string;
  studentEmail: string;
  studyForm: string;
  group: string;
  direction: string;
  directionFull: string;
  supervisorId: number | null;
  supervisorName: string | null;
  supervisorTitle: string | null;
  supervisorLoad: string | null;
  topicTitle: string;
  topicOriginNote: string;
  submittedDate: string;
  deadlineDate: string;
  stageLabel: string;
  comment: string;
  status: ApplicationStatusKey;
  history: Array<{
    id: string;
    title: string;
    timeLabel: string;
    active?: boolean;
  }>;
}

export interface ZavkaApplicationsPageProps {
  applications?: ZavkaApplicationItem[];
  totalStudentsCount?: number;
  selectedApplicationId?: number | null;
  onOpenDetails?: (application: ZavkaApplicationItem) => void;
  onOpenUserProfile?: (payload: {
    id: number;
    role: 'student' | 'nauchruk';
    name: string;
  }) => void;
}

export const INITIAL_ZAVKAF_APPLICATIONS: ZavkaApplicationItem[] = [
  {
    id: 412,
    numberCode: '0412',
    studentId: 101,
    studentName: 'Иванова А. И.',
    studentFullName: 'Иванова Анна Игоревна',
    studentEmail: 'a.ivanova@university.ru',
    studyForm: 'очная',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    directionFull: '09.03.04 «Программная инженерия»',
    supervisorId: 201,
    supervisorName: 'Петрова И. В.',
    supervisorTitle: 'Петрова Ирина Владимировна',
    supervisorLoad: 'Доцент, кандидат технических наук · Нагрузка: 4 из 6 студентов',
    topicTitle:
      'Разработка системы рекомендаций учебных материалов на основе анализа успеваемости и индивидуальных траекторий студентов',
    topicOriginNote: 'Тема предложена студентом, ожидает утверждения кафедрой',
    submittedDate: '12.05.2025',
    deadlineDate: '19.05.2025',
    stageLabel: 'Рассмотрение заведующим кафедрой',
    comment: '—',
    status: 'pending',
    history: [
      {
        id: 'h1',
        title: 'Ожидает решения заведующего',
        timeLabel: 'Сегодня, 14.05.2025',
        active: true,
      },
      {
        id: 'h2',
        title: 'Проверил секретарь',
        timeLabel: '13.05.2025, 10:45',
      },
      {
        id: 'h3',
        title: 'Заявка подана студентом',
        timeLabel: '12.05.2025, 16:20',
      },
    ],
  },
  {
    id: 411,
    numberCode: '0411',
    studentId: 102,
    studentName: 'Козлов Д. Э.',
    studentFullName: 'Козлов Дмитрий Эдуардович',
    studentEmail: 'd.kozlov@university.ru',
    studyForm: 'очная',
    group: 'ИС-22-1',
    direction: '09.03.02',
    directionFull: '09.03.02 «Информационные системы и технологии»',
    supervisorId: 202,
    supervisorName: 'Смирнова О. Г.',
    supervisorTitle: 'Смирнова Ольга Геннадьевна',
    supervisorLoad: 'Доцент, к.т.н. · Нагрузка: 5 из 6 студентов',
    topicTitle:
      'Проектирование сервиса для автоматизации заявок на темы выпускных квалификационных работ и учёта кафедральной отчётности',
    topicOriginNote: 'Тема согласована с руководителем',
    submittedDate: '11.05.2025',
    deadlineDate: '18.05.2025',
    stageLabel: 'Доработка формулировки темы',
    comment: 'Уточнить перечень входных данных и ролей пользователей.',
    status: 'rework',
    history: [
      {
        id: 'h21',
        title: 'Отправлена на доработку',
        timeLabel: '12.05.2025, 11:10',
        active: true,
      },
      {
        id: 'h22',
        title: 'Заявка подана студентом',
        timeLabel: '11.05.2025, 15:00',
      },
    ],
  },
  {
    id: 410,
    numberCode: '0410',
    studentId: 103,
    studentName: 'Смирнова А. М.',
    studentFullName: 'Смирнова Анна Михайловна',
    studentEmail: 'a.smirnova@university.ru',
    studyForm: 'очная',
    group: 'ИС-22-1',
    direction: '09.03.02',
    directionFull: '09.03.02 «Информационные системы и технологии»',
    supervisorId: 203,
    supervisorName: 'Соколов П. Г.',
    supervisorTitle: 'Соколов Павел Григорьевич',
    supervisorLoad: 'Профессор, д.т.н. · Нагрузка: 6 из 6 студентов',
    topicTitle:
      'Анализ уязвимостей и разработка механизмов защиты персональных данных в распределённой информационной системе университета с учетом современных требований ИБ',
    topicOriginNote: 'Требуется корректировка области исследования',
    submittedDate: '10.05.2025',
    deadlineDate: '17.05.2025',
    stageLabel: 'Завершено отклонением',
    comment: 'Тема не соответствует профилю выбранного научного руководителя.',
    status: 'rejected',
    history: [
      {
        id: 'h31',
        title: 'Заявка отклонена',
        timeLabel: '11.05.2025, 09:40',
        active: true,
      },
      {
        id: 'h32',
        title: 'Заявка подана студентом',
        timeLabel: '10.05.2025, 13:25',
      },
    ],
  },
  {
    id: 409,
    numberCode: '0409',
    studentId: 104,
    studentName: 'Петров С. В.',
    studentFullName: 'Петров Сергей Викторович',
    studentEmail: 's.petrov@university.ru',
    studyForm: 'очная',
    group: 'ПИ-22-2',
    direction: '09.03.04',
    directionFull: '09.03.04 «Программная инженерия»',
    supervisorId: 204,
    supervisorName: 'Васильев А. А.',
    supervisorTitle: 'Васильев Алексей Александрович',
    supervisorLoad: 'Старший преподаватель · Нагрузка: 3 из 5 студентов',
    topicTitle:
      'Разработка алгоритмов машинного обучения для прогнозирования оттока пользователей в SaaS-сервисах с анализом поведенческих паттернов',
    topicOriginNote: 'Ожидает согласования кафедры',
    submittedDate: '09.05.2025',
    deadlineDate: '16.05.2025',
    stageLabel: 'На согласовании',
    comment: '—',
    status: 'pending',
    history: [
      {
        id: 'h41',
        title: 'На согласовании у заведующего',
        timeLabel: '10.05.2025, 12:00',
        active: true,
      },
      {
        id: 'h42',
        title: 'Заявка подана студентом',
        timeLabel: '09.05.2025, 17:15',
      },
    ],
  },
  {
    id: 408,
    numberCode: '0408',
    studentId: 105,
    studentName: 'Сидоров М. П.',
    studentFullName: 'Сидоров Максим Павлович',
    studentEmail: 'm.sidorov@university.ru',
    studyForm: 'очная',
    group: 'ИВТ-21-3',
    direction: '09.03.04',
    directionFull: '09.03.04 «Программная инженерия»',
    supervisorId: null,
    supervisorName: null,
    supervisorTitle: null,
    supervisorLoad: null,
    topicTitle: 'Нет данных',
    topicOriginNote: 'Тема и руководитель ещё не назначены',
    submittedDate: '08.05.2025',
    deadlineDate: '15.05.2025',
    stageLabel: 'Ожидание данных от студента',
    comment: '—',
    status: 'no_data',
    history: [
      {
        id: 'h51',
        title: 'Создана карточка студента',
        timeLabel: '08.05.2025, 10:00',
        active: true,
      },
    ],
  },
  {
    id: 407,
    numberCode: '0407',
    studentId: 106,
    studentName: 'Кузнецова Е. А.',
    studentFullName: 'Кузнецова Екатерина Андреевна',
    studentEmail: 'e.kuznetsova@university.ru',
    studyForm: 'очная',
    group: 'ПИ-21-1',
    direction: '09.03.04',
    directionFull: '09.03.04 «Программная инженерия»',
    supervisorId: 205,
    supervisorName: 'Михайлов Д. О.',
    supervisorTitle: 'Михайлов Денис Олегович',
    supervisorLoad: 'Доцент, к.т.н. · Нагрузка: 4 из 6 студентов',
    topicTitle:
      'Оптимизация производительности баз данных NoSQL в высоконагруженных системах электронного обучения и аналитики',
    topicOriginNote: 'Тема утверждена приказом по кафедре',
    submittedDate: '07.05.2025',
    deadlineDate: '14.05.2025',
    stageLabel: 'Тема утверждена',
    comment: 'Согласовано без замечаний.',
    status: 'approved',
    history: [
      {
        id: 'h61',
        title: 'Тема утверждена',
        timeLabel: '08.05.2025, 14:30',
        active: true,
      },
      {
        id: 'h62',
        title: 'Заявка подана студентом',
        timeLabel: '07.05.2025, 11:20',
      },
    ],
  },
  {
    id: 406,
    numberCode: '0406',
    studentId: 107,
    studentName: 'Морозов В. Д.',
    studentFullName: 'Морозов Виктор Дмитриевич',
    studentEmail: 'v.morozov@university.ru',
    studyForm: 'очная',
    group: 'ИС-22-1',
    direction: '09.03.02',
    directionFull: '09.03.02 «Информационные системы и технологии»',
    supervisorId: 206,
    supervisorName: 'Григорьев К. И.',
    supervisorTitle: 'Григорьев Кирилл Игоревич',
    supervisorLoad: 'Доцент, к.т.н. · Нагрузка: 5 из 6 студентов',
    topicTitle:
      'Интеграция микросервисной архитектуры в существующие корпоративные ERP-системы среднего масштаба с обеспечением отказоустойчивости',
    topicOriginNote: 'Требуется уточнить метрики оценки',
    submittedDate: '06.05.2025',
    deadlineDate: '13.05.2025',
    stageLabel: 'На доработке',
    comment: 'Добавить схему взаимодействия сервисов при сбое брокера сообщений.',
    status: 'rework',
    history: [
      {
        id: 'h71',
        title: 'Отправлена на доработку',
        timeLabel: '07.05.2025, 16:05',
        active: true,
      },
      {
        id: 'h72',
        title: 'Заявка подана студентом',
        timeLabel: '06.05.2025, 12:50',
      },
    ],
  },
];

const STATUS_BADGES: Record<
  ApplicationStatusKey,
  { label: string; className: string }
> = {
  approved: {
    label: 'Тема утверждена',
    className: 'app-badge--approved',
  },
  rework: {
    label: 'На доработке',
    className: 'app-badge--rework',
  },
  rejected: {
    label: 'Отклонена',
    className: 'app-badge--rejected',
  },
  pending: {
    label: 'На согласовании',
    className: 'app-badge--pending',
  },
  no_data: {
    label: 'Нет данных',
    className: 'app-badge--nodata',
  },
};

type SortField = 'studentName' | 'group' | 'direction' | 'supervisorName' | 'topicTitle' | 'submittedDate' | 'status';

export const ZavkaApplicationsPage: React.FC<ZavkaApplicationsPageProps> = ({
  applications = INITIAL_ZAVKAF_APPLICATIONS,
  totalStudentsCount = 400,
  selectedApplicationId = null,
  onOpenDetails,
  onOpenUserProfile,
}) => {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'date_desc'>('name_asc');
  const [sortField, setSortField] = useState<SortField>('studentName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedIds, setExpandedIds] = useState<number[]>([410]);
  const [checkedIds, setCheckedIds] = useState<number[]>([412, 411, 410, 409, 408, 407, 406]);
  const [currentPage, setCurrentPage] = useState(50);

  const pageSize = 7;
  const totalPages = 100;

  const groupOptions = useMemo(
    () => Array.from(new Set(applications.map((item) => item.group))),
    [applications],
  );

  const directionOptions = useMemo(
    () => Array.from(new Set(applications.map((item) => item.direction))),
    [applications],
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();

    const matched = applications.filter((item) => {
      const matchesSearch =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.studentFullName.toLowerCase().includes(q) ||
        item.topicTitle.toLowerCase().includes(q) ||
        (item.supervisorName?.toLowerCase().includes(q) ?? false);

      const matchesGroup = groupFilter === 'all' || item.group === groupFilter;
      const matchesDirection =
        directionFilter === 'all' || item.direction === directionFilter;

      return matchesSearch && matchesGroup && matchesDirection;
    });

    const sorted = [...matched].sort((a, b) => {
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

    return sorted;
  }, [applications, search, groupFilter, directionFilter, sortField, sortDir]);

  const handleSortDropdownChange = (value: 'name_asc' | 'name_desc' | 'date_desc') => {
    setSortBy(value);
    if (value === 'name_asc') {
      setSortField('studentName');
      setSortDir('asc');
    } else if (value === 'name_desc') {
      setSortField('studentName');
      setSortDir('desc');
    } else {
      setSortField('submittedDate');
      setSortDir('desc');
    }
  };

  const handleColumnSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleCheck = (id: number) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleReset = () => {
    setSearch('');
    setGroupFilter('all');
    setDirectionFilter('all');
    setSortBy('name_asc');
    setSortField('studentName');
    setSortDir('asc');
    setCurrentPage(50);
  };

  const renderSortIndicator = (field: SortField) => {
    if (sortField === field) {
      return <span className="app-sort-arrow app-sort-arrow--active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    }
    return <span className="app-sort-arrow">⇅</span>;
  };

  const visibleItems = filteredList.slice(0, pageSize);

  return (
    <div className="app-page">
      <div className="app-header">
        <h1 className="app-title">Заявки</h1>
        <p className="app-subtitle">
          Заявки студентов на утверждение темы ВКР · всего {totalStudentsCount}
        </p>
      </div>

      <div className="app-filters">
        <div className="app-search-wrap">
          <Search size={16} className="app-search-icon" />
          <input
            type="search"
            className="app-search-input"
            placeholder="Например, Иванова А. И."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          aria-label="Группа"
          className="app-select"
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
        >
          <option value="all">Группа: все</option>
          {groupOptions.map((grp) => (
            <option key={grp} value={grp}>
              Группа: {grp}
            </option>
          ))}
        </select>

        <select
          aria-label="Направление"
          className="app-select"
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value)}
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
          className="app-select"
          value={sortBy}
          onChange={(e) =>
            handleSortDropdownChange(
              e.target.value as 'name_asc' | 'name_desc' | 'date_desc',
            )
          }
        >
          <option value="name_asc">Сортировка: от А до Я</option>
          <option value="name_desc">Сортировка: от Я до А</option>
          <option value="date_desc">Сортировка: по дате</option>
        </select>

        <button
          type="button"
          className="app-reset-btn"
          onClick={handleReset}
        >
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
                    onClick={() => handleColumnSort('direction')}
                  >
                    <span>НАПР.</span>
                    {renderSortIndicator('direction')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="app-th-btn"
                    onClick={() => handleColumnSort('supervisorName')}
                  >
                    <span>РУКОВОДИТЕЛЬ</span>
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
                    onClick={() => handleColumnSort('submittedDate')}
                  >
                    <span>ДАТА</span>
                    {renderSortIndicator('submittedDate')}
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
              {visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="app-empty-cell">
                    Заявки по выбранным критериям не найдены
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => {
                  const isExpanded = expandedIds.includes(item.id);
                  const isChecked = checkedIds.includes(item.id);
                  const isSelected = selectedApplicationId === item.id;
                  const badge = STATUS_BADGES[item.status];
                  const hasExpandableTopic = item.topicTitle.length > 56;

                  return (
                    <tr
                      key={item.id}
                      className={isSelected ? 'app-row--selected' : ''}
                    >
                      <td className="app-student-cell">
                        {onOpenUserProfile ? (
                          <button
                            type="button"
                            className="app-student-btn"
                            onClick={() =>
                              onOpenUserProfile({
                                id: item.studentId,
                                role: 'student',
                                name: item.studentFullName,
                              })
                            }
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
                      <td className="app-muted">{item.direction}</td>
                      <td>
                        {item.supervisorName && item.supervisorId ? (
                          <button
                            type="button"
                            className="app-link-btn"
                            onClick={() =>
                              onOpenUserProfile?.({
                                id: item.supervisorId!,
                                role: 'nauchruk',
                                name: item.supervisorTitle ?? item.supervisorName!,
                              })
                            }
                          >
                            {item.supervisorName}
                          </button>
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
                            onClick={() => toggleExpand(item.id)}
                          >
                            {isExpanded ? 'Свернуть ∧' : 'Развернуть ∨'}
                          </button>
                        )}
                      </td>
                      <td className="app-muted app-date-cell">
                        {item.submittedDate}
                      </td>
                      <td>
                        <span className={`app-badge ${badge.className}`}>
                          <span className="app-badge-dot" />
                          <span>{badge.label}</span>
                        </span>
                      </td>
                      <td>
                        <div className="app-actions-cell">
                          <button
                            type="button"
                            className="app-open-btn"
                            onClick={() => onOpenDetails?.(item)}
                          >
                            <Eye size={14} />
                            <span>Открыть</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Выбрать заявку ${item.studentName}`}
                            aria-pressed={isChecked}
                            className={`app-check-btn ${
                              isChecked ? 'app-check-btn--checked' : ''
                            }`}
                            onClick={() => toggleCheck(item.id)}
                          >
                            {isChecked && <Check size={14} strokeWidth={2.5} />}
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

        <div className="app-footer">
          <div className="app-summary">
            Показано {visibleItems.length} из {totalStudentsCount} студентов
          </div>

          <div className="app-pagination" aria-label="Навигация по страницам">
            <button
              type="button"
              className="app-page-btn"
              aria-label="Предыдущая страница"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} />
            </button>

            <button
              type="button"
              className={`app-page-btn ${currentPage === 1 ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(1)}
            >
              1
            </button>
            <button
              type="button"
              className={`app-page-btn ${currentPage === 2 ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(2)}
            >
              2
            </button>

            <span className="app-page-dots">...</span>

            <button
              type="button"
              className={`app-page-btn ${currentPage === 49 ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(49)}
            >
              49
            </button>
            <button
              type="button"
              className={`app-page-btn ${currentPage === 50 ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(50)}
            >
              50
            </button>
            <button
              type="button"
              className={`app-page-btn ${currentPage === 51 ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(51)}
            >
              51
            </button>

            <span className="app-page-dots">...</span>

            <button
              type="button"
              className={`app-page-btn ${currentPage === totalPages ? 'app-page-btn--active' : ''}`}
              onClick={() => setCurrentPage(totalPages)}
            >
              {totalPages}
            </button>

            <button
              type="button"
              className="app-page-btn"
              aria-label="Следующая страница"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};