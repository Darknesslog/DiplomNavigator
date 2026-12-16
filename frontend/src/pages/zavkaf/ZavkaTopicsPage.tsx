import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import './ZavkaTopicsPage.css';

export type TopicStatusKey =
  | 'approved'
  | 'rework'
  | 'pending'
  | 'rejected'
  | 'no_data';

export interface TopicMiniMilestone {
  id: string;
  label: string;
  state: 'done' | 'current_ok' | 'current_late' | 'upcoming';
}

export interface TopicAssignedStudent {
  id: number;
  shortName: string;
  group: string;
  stageStatusText: string;
  isOverdue?: boolean;
  milestones: TopicMiniMilestone[];
}

export interface ZavkaTopicItem {
  id: number;
  title: string;
  description: string;
  supervisorShort: string;
  supervisorFull: string;
  supervisorRole: string;
  supervisorLoadText: string;
  studentsCount: number;
  studentsCountLabel: string;
  directionCode: string;
  status: TopicStatusKey;
  assignedStudents: TopicAssignedStudent[];
}

const DEFAULT_MINI_MILESTONES: TopicMiniMilestone[] = [
  { id: 'm1', label: 'Выбор темы', state: 'done' },
  { id: 'm2', label: 'Утвержд. темы', state: 'done' },
  { id: 'm3', label: 'Глава 1', state: 'done' },
  { id: 'm4', label: 'Глава 2', state: 'current_ok' },
  { id: 'm5', label: 'Глава 3', state: 'upcoming' },
  { id: 'm6', label: 'Практика', state: 'upcoming' },
  { id: 'm7', label: 'Предзащи.', state: 'upcoming' },
  { id: 'm8', label: 'Защита', state: 'upcoming' },
];

export const INITIAL_ZAVKAF_TOPICS: ZavkaTopicItem[] = [
  {
    id: 1,
    title:
      'Разработка системы рекомендаций учебных материалов на основе анализа успеваемости и индивидуальных траекторий студентов',
    description:
      'Система призвана автоматизировать процесс подбора образовательного контента для обучающихся на основе их текущих оценок, пройденных курсов и выявленных интересов, используя алгоритмы коллаборативной фильтрации.',
    supervisorShort: 'Петрова И. В.',
    supervisorFull: 'Петрова Ирина Владимировна',
    supervisorRole: 'Доцент, кандидат технических наук',
    supervisorLoadText: 'Загрузка: 4 из 6 студентов',
    studentsCount: 2,
    studentsCountLabel: '2 студента',
    directionCode: '09.03.04',
    status: 'approved',
    assignedStudents: [
      {
        id: 101,
        shortName: 'Иванова А. И.',
        group: 'ПИ-21-1',
        stageStatusText: 'Этап: Вторая глава · в срок',
        milestones: DEFAULT_MINI_MILESTONES,
      },
      {
        id: 102,
        shortName: 'Козлов Д. Э.',
        group: 'ИС-22-1',
        stageStatusText: 'Этап: Первая глава · просрочен',
        isOverdue: true,
        milestones: [
          { id: 'm1', label: 'Выбор темы', state: 'done' },
          { id: 'm2', label: 'Утвержд. темы', state: 'done' },
          { id: 'm3', label: 'Глава 1', state: 'current_late' },
          { id: 'm4', label: 'Глава 2', state: 'upcoming' },
          { id: 'm5', label: 'Глава 3', state: 'upcoming' },
          { id: 'm6', label: 'Практика', state: 'upcoming' },
          { id: 'm7', label: 'Предзащи.', state: 'upcoming' },
          { id: 'm8', label: 'Защита', state: 'upcoming' },
        ],
      },
    ],
  },
  {
    id: 2,
    title:
      'Проектирование сервиса для автоматизации заявок на темы выпускных квалификационных работ в информационной системе университета',
    description:
      'Веб-сервис для подачи, проверки и согласования заявок студентов на темы ВКР с единым журналом статусов и уведомлениями.',
    supervisorShort: 'Смирнова О. Г.',
    supervisorFull: 'Смирнова Ольга Геннадьевна',
    supervisorRole: 'Доцент, кандидат технических наук',
    supervisorLoadText: 'Загрузка: 3 из 5 студентов',
    studentsCount: 1,
    studentsCountLabel: '1 студент',
    directionCode: '09.03.02',
    status: 'rework',
    assignedStudents: [
      {
        id: 103,
        shortName: 'Морозов А. П.',
        group: 'ИС-22-1',
        stageStatusText: 'Этап: Утвержд. темы · в срок',
        milestones: DEFAULT_MINI_MILESTONES.map((m, idx) =>
          idx === 1
            ? { ...m, state: 'current_ok' }
            : idx > 1
              ? { ...m, state: 'upcoming' }
              : m,
        ),
      },
    ],
  },
  {
    id: 3,
    title:
      'Анализ уязвимостей и разработка механизмов защиты персональных данных в распределённой системе',
    description:
      'Исследование векторов атак на микросервисы и внедрение политик аудита, шифрования и разграничения доступа.',
    supervisorShort: 'Соколов П. Г.',
    supervisorFull: 'Соколов Павел Григорьевич',
    supervisorRole: 'Профессор, доктор технических наук',
    supervisorLoadText: 'Загрузка: 5 из 6 студентов',
    studentsCount: 3,
    studentsCountLabel: '3 студента',
    directionCode: '09.03.02',
    status: 'pending',
    assignedStudents: [
      {
        id: 104,
        shortName: 'Волкова Е. С.',
        group: 'ИС-22-1',
        stageStatusText: 'Этап: Глава 1 · в срок',
        milestones: DEFAULT_MINI_MILESTONES.map((m, idx) =>
          idx === 2
            ? { ...m, state: 'current_ok' }
            : idx > 2
              ? { ...m, state: 'upcoming' }
              : m,
        ),
      },
    ],
  },
  {
    id: 4,
    title:
      'Разработка веб-интерфейса для мониторинга этапов выпускной квалификационной работы',
    description:
      'Интерфейс контроля прогресса подготовки ВКР с визуализацией контрольных точек и сроков сдачи.',
    supervisorShort: 'Иванов С. С.',
    supervisorFull: 'Иванов Сергей Сергеевич',
    supervisorRole: 'Старший преподаватель',
    supervisorLoadText: 'Загрузка: 2 из 4 студентов',
    studentsCount: 2,
    studentsCountLabel: '2 студента',
    directionCode: '09.03.04',
    status: 'rejected',
    assignedStudents: [
      {
        id: 105,
        shortName: 'Орлов Н. Д.',
        group: 'ПИ-21-2',
        stageStatusText: 'Этап: Выбор темы · в срок',
        milestones: DEFAULT_MINI_MILESTONES.map((m, idx) =>
          idx === 0
            ? { ...m, state: 'current_ok' }
            : { ...m, state: 'upcoming' },
        ),
      },
    ],
  },
  {
    id: 5,
    title:
      'Исследование алгоритмов машинного обучения для прогнозирования академической успеваемости',
    description:
      'Сравнение моделей градиентного бустинга и нейросетей при раннем выявлении рисков отчисления.',
    supervisorShort: 'Петрова И. В.',
    supervisorFull: 'Петрова Ирина Владимировна',
    supervisorRole: 'Доцент, кандидат технических наук',
    supervisorLoadText: 'Загрузка: 4 из 6 студентов',
    studentsCount: 1,
    studentsCountLabel: '1 студент',
    directionCode: '09.03.04',
    status: 'approved',
    assignedStudents: [
      {
        id: 106,
        shortName: 'Зайцева М. В.',
        group: 'ПИ-21-1',
        stageStatusText: 'Этап: Глава 2 · в срок',
        milestones: DEFAULT_MINI_MILESTONES,
      },
    ],
  },
  {
    id: 6,
    title: 'Нет назначенной темы',
    description: '',
    supervisorShort: '',
    supervisorFull: '',
    supervisorRole: '',
    supervisorLoadText: '',
    studentsCount: 0,
    studentsCountLabel: '0',
    directionCode: '09.03.04',
    status: 'no_data',
    assignedStudents: [],
  },
];

const TOPIC_STATUS_META: Record<
  TopicStatusKey,
  { label: string; className: string }
> = {
  approved: {
    label: 'Утверждена',
    className: 'top-badge--approved',
  },
  rework: {
    label: 'На доработке',
    className: 'top-badge--rework',
  },
  pending: {
    label: 'На согласовании',
    className: 'top-badge--pending',
  },
  rejected: {
    label: 'Отклонена',
    className: 'top-badge--rejected',
  },
  no_data: {
    label: 'Нет данных',
    className: 'top-badge--nodata',
  },
};

export interface ZavkaTopicsPageProps {
  topics?: ZavkaTopicItem[];
  totalTopicsCount?: number;
}

export const ZavkaTopicsPage: React.FC<ZavkaTopicsPageProps> = ({
  topics = INITIAL_ZAVKAF_TOPICS,
  totalTopicsCount = 48,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [reassignNoticeOpen, setReassignNoticeOpen] = useState(false);

  const directions = useMemo(
    () => Array.from(new Set(topics.map((t) => t.directionCode))),
    [topics],
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = topics.filter((item) => {
      const matchesDirection =
        directionFilter === 'all' || item.directionCode === directionFilter;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.supervisorShort.toLowerCase().includes(q) ||
        item.supervisorFull.toLowerCase().includes(q) ||
        item.directionCode.toLowerCase().includes(q);

      return matchesDirection && matchesSearch;
    });

    return [...list].sort((a, b) => {
      const cmp = a.title.localeCompare(b.title, 'ru');
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [topics, searchQuery, directionFilter, sortOrder]);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? null,
    [topics, selectedTopicId],
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setDirectionFilter('all');
    setSortOrder('asc');
  };

  const toggleExpand = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenTopic = (topic: ZavkaTopicItem) => {
    if (topic.status === 'no_data') return;
    setSelectedTopicId(topic.id);
  };

  const pageItems = [1, 2, '...', 8] as const;

  return (
    <div className="top-page">
      <div className="top-header">
        <h1 className="top-title">Темы кафедры</h1>
        <p className="top-subtitle">
          Темы ВКР кафедры, научные руководители и назначенные студенты · всего{' '}
          {totalTopicsCount} тем
        </p>
      </div>

      <div className="top-filters-bar">
        <div className="top-search-box">
          <Search size={16} className="top-search-icon" />
          <input
            type="text"
            className="top-search-input"
            placeholder="Например, Разработка системы рекомендаций"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          aria-label="Направление"
          className="top-select"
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
              <th>НАЗВАНИЕ ТЕМЫ ВКР ⇅</th>
              <th>НАУЧНЫЙ РУКОВОДИТЕЛЬ ⇅</th>
              <th>КОЛ-ВО СТУДЕНТОВ ⇅</th>
              <th>НАПРАВЛЕНИЕ ⇅</th>
              <th>СТАТУС</th>
              <th>ДЕЙСТВИЯ</th>
            </tr>
          </thead>
          <tbody>
            {filteredTopics.length === 0 ? (
              <tr>
                <td colSpan={6} className="top-empty-cell">
                  Темы по заданным фильтрам не найдены
                </td>
              </tr>
            ) : (
              filteredTopics.map((topic) => {
                const isSelected = selectedTopicId === topic.id;
                const isExpanded = !!expandedIds[topic.id];
                const badge = TOPIC_STATUS_META[topic.status];
                const isNoData = topic.status === 'no_data';

                return (
                  <tr
                    key={topic.id}
                    className={`top-row ${
                      isSelected ? 'top-row--selected' : ''
                    } ${isNoData ? 'top-row--muted' : ''}`}
                    onClick={() => handleOpenTopic(topic)}
                  >
                    <td className="top-title-cell">
                      {isNoData ? (
                        <span className="top-nodata-text">{topic.title}</span>
                      ) : (
                        <>
                          <div
                            className={
                              isExpanded
                                ? 'top-topic-text top-topic-text--expanded'
                                : 'top-topic-text'
                            }
                          >
                            {topic.title}
                          </div>
                          <button
                            type="button"
                            className="top-expand-btn"
                            onClick={(e) => toggleExpand(e, topic.id)}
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
                      )}
                    </td>

                    <td>
                      {topic.supervisorShort ? (
                        <button
                          type="button"
                          className="top-link-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenTopic(topic);
                          }}
                        >
                          {topic.supervisorShort}
                        </button>
                      ) : (
                        <span className="top-dash">—</span>
                      )}
                    </td>

                    <td>
                      {topic.studentsCount > 0 ? (
                        <span>
                          <strong className="top-count-num">
                            {topic.studentsCount}
                          </strong>{' '}
                          <span className="top-count-unit">
                            {topic.studentsCount === 1
                              ? 'студент'
                              : 'студента'}
                          </span>
                        </span>
                      ) : (
                        <span className="top-count-unit">0</span>
                      )}
                    </td>

                    <td>{topic.directionCode}</td>

                    <td>
                      <span className={`top-badge ${badge.className}`}>
                        <span className="top-badge-dot" />
                        <span>{badge.label}</span>
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="top-open-btn"
                        disabled={isNoData}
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

      <div className="top-pagination-bar">
        <span className="top-pagination-info">
          Показано {filteredTopics.length} из {totalTopicsCount} тем
        </span>

        <nav className="top-pagination" aria-label="Пагинация тем">
          <button
            type="button"
            className="top-page-btn"
            aria-label="Предыдущая страница"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={15} />
          </button>

          {pageItems.map((item, idx) =>
            item === '...' ? (
              <span key={`dots-${idx}`} className="top-page-dots">
                ...
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`top-page-btn ${
                  currentPage === item ? 'top-page-btn--active' : ''
                }`}
                onClick={() => setCurrentPage(item)}
              >
                {item}
              </button>
            ),
          )}

          <button
            type="button"
            className="top-page-btn"
            aria-label="Следующая страница"
            onClick={() => setCurrentPage((p) => Math.min(8, p + 1))}
          >
            <ChevronRight size={15} />
          </button>
        </nav>
      </div>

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
              <h2 className="top-drawer-title">Карточка темы</h2>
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
                <span
                  className={`top-badge ${
                    TOPIC_STATUS_META[selectedTopic.status].className
                  }`}
                >
                  <span className="top-badge-dot" />
                  <span>{TOPIC_STATUS_META[selectedTopic.status].label}</span>
                </span>
              </section>

              {selectedTopic.description && (
                <section className="top-drawer-section top-drawer-section--bordered">
                  <div className="top-drawer-kicker">ОПИСАНИЕ</div>
                  <p className="top-drawer-desc">{selectedTopic.description}</p>
                </section>
              )}

              {selectedTopic.supervisorFull && (
                <section className="top-drawer-section top-drawer-section--bordered">
                  <div className="top-drawer-kicker">НАУЧНЫЙ РУКОВОДИТЕЛЬ</div>
                  <div className="top-drawer-sup-name">
                    {selectedTopic.supervisorFull}
                  </div>
                  <div className="top-drawer-sup-role">
                    {selectedTopic.supervisorRole}
                  </div>
                  <div className="top-drawer-sup-load">
                    <Users size={14} />
                    <span>{selectedTopic.supervisorLoadText}</span>
                  </div>
                </section>
              )}

              <section className="top-drawer-section top-drawer-section--bordered">
                <div className="top-drawer-kicker">
                  НАЗНАЧЕННЫЕ СТУДЕНТЫ · {selectedTopic.assignedStudents.length}
                </div>

                <div className="top-students-stack">
                  {selectedTopic.assignedStudents.map((st) => (
                    <div key={st.id} className="top-student-card">
                      <div className="top-student-card-top">
                        <span className="top-student-card-name">
                          {st.shortName}
                        </span>
                        <span className="top-group-pill">{st.group}</span>
                      </div>

                      <div
                        className={`top-student-stage-note ${
                          st.isOverdue
                            ? 'top-student-stage-note--overdue'
                            : 'top-student-stage-note--ok'
                        }`}
                      >
                        {st.stageStatusText}
                      </div>

                      <div className="top-mini-grid">
                        {st.milestones.map((m) => (
                          <div key={m.id} className="top-mini-cell">
                            <span
                              className={`top-mini-dot top-mini-dot--${m.state}`}
                            />
                            <span className="top-mini-label">{m.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="top-drawer-footer">
              <button
                type="button"
                className="top-drawer-close-btn"
                onClick={() => setSelectedTopicId(null)}
              >
                Закрыть
              </button>
              <button
                type="button"
                className="top-drawer-reassign-btn"
                onClick={() => setReassignNoticeOpen(true)}
              >
                Изменить назначение
              </button>
            </div>
          </aside>
        </div>
      )}

      {reassignNoticeOpen && (
        <div
          className="top-modal-backdrop"
          onClick={() => setReassignNoticeOpen(false)}
        >
          <div className="top-modal" onClick={(e) => e.stopPropagation()}>
            <div className="top-modal-head">
              <h2 className="top-modal-title">Изменение назначения</h2>
              <button
                type="button"
                className="top-drawer-close"
                aria-label="Закрыть"
                onClick={() => setReassignNoticeOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="top-modal-text">
              Здесь можно изменить закреплённого руководителя или состав
              студентов по выбранной теме ВКР.
            </p>
            <div className="top-modal-actions">
              <button
                type="button"
                className="top-drawer-close-btn"
                onClick={() => setReassignNoticeOpen(false)}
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