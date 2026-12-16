import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Info, X } from 'lucide-react';
import { APP_ROUTES } from '../../app/routes';
import {
  fetchDepartmentBookingRequests,
  fetchDepartmentSupervisorsDirectory,
  fetchDepartmentTopicProposals,
} from '../../shared/api/department';
import {
  buildSupervisorNameMap,
  formatDateTimeRu,
  getInvitationStatusLabel,
  getRequestStatusBadgeClass,
  mapBookingRequestToItem,
  mapTopicProposalToItem,
  type DepartmentRequestItem,
  type DepartmentRequestType,
} from './zavkafHelpers';
import './ZavkaApplicationDetailsPage.css';

export interface ZavkaApplicationDetailsPageProps {
  onBackToApplications: (type?: DepartmentRequestType) => void;
  onProceedToDecision: (type: DepartmentRequestType, id: number) => void;
}

export const ZavkaApplicationDetailsPage: React.FC<
  ZavkaApplicationDetailsPageProps
> = ({ onBackToApplications, onProceedToDecision }) => {
  const [searchParams] = useSearchParams();
  const rawType = searchParams.get('type');
  const rawId = searchParams.get('id');

  const requestType: DepartmentRequestType | null =
    rawType === 'application' || rawType === 'proposal' ? rawType : null;
  const parsedId = rawId ? Number(rawId) : NaN;
  const requestId =
    Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const [item, setItem] = useState<DepartmentRequestItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summaryVisible, setSummaryVisible] = useState(true);

  const fetchRecord = useCallback(async (): Promise<{
    item: DepartmentRequestItem | null;
    notFound: boolean;
    error: string | null;
  }> => {
    if (!requestType || !requestId) {
      return { item: null, notFound: true, error: null };
    }

    try {
      if (requestType === 'application') {
        const [bookings, supervisors] = await Promise.all([
          fetchDepartmentBookingRequests(),
          fetchDepartmentSupervisorsDirectory().catch(() => []),
        ]);
        const found = bookings.find((row) => row.id === requestId);
        if (!found) {
          return { item: null, notFound: true, error: null };
        }
        const supervisorNames = buildSupervisorNameMap(supervisors);
        return {
          item: mapBookingRequestToItem(found, supervisorNames),
          notFound: false,
          error: null,
        };
      }

      const proposals = await fetchDepartmentTopicProposals();
      const found = proposals.find((row) => row.id === requestId);
      if (!found) {
        return { item: null, notFound: true, error: null };
      }
      return {
        item: mapTopicProposalToItem(found),
        notFound: false,
        error: null,
      };
    } catch (error: unknown) {
      return {
        item: null,
        notFound: false,
        error:
          error instanceof Error
            ? error.message
            : 'Не удалось загрузить данные заявки.',
      };
    }
  }, [requestType, requestId]);

  const applyRecord = useCallback(
    (result: Awaited<ReturnType<typeof fetchRecord>>) => {
      setItem(result.item);
      setNotFound(result.notFound);
      setLoadError(result.error);
    },
    [],
  );

  useEffect(() => {
    if (!requestType || !requestId) return;
    let active = true;

    void fetchRecord()
      .then((result) => {
        if (!active) return;
        applyRecord(result);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchRecord, applyRecord, requestType, requestId]);

  if (!requestType || !requestId || (!isLoading && notFound)) {
    return <Navigate to={APP_ROUTES.zavkaf.applications} replace />;
  }

  const handleRetry = async () => {
    setIsLoading(true);
    setLoadError(null);
    const result = await fetchRecord();
    applyRecord(result);
    setIsLoading(false);
  };

  if (isLoading) {
    return (
      <div className="det-page">
        <button
          type="button"
          className="det-back-link"
          onClick={() => onBackToApplications(requestType)}
        >
          <ArrowLeft size={15} />
          <span>Назад к списку</span>
        </button>
        <div className="det-card">Загрузка карточки...</div>
      </div>
    );
  }

  if (loadError || !item) {
    return (
      <div className="det-page">
        <button
          type="button"
          className="det-back-link"
          onClick={() => onBackToApplications(requestType)}
        >
          <ArrowLeft size={15} />
          <span>Назад к списку</span>
        </button>
        <div className="det-error-banner" role="alert">
          <span>{loadError || 'Не удалось загрузить запись.'}</span>
          <button
            type="button"
            className="det-retry-btn"
            onClick={() => void handleRetry()}
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  const badgeClass = getRequestStatusBadgeClass(item.status, 'det-badge');
  const supervisorInitials = (
    item.supervisorFullName ??
    item.supervisorName ??
    'НР'
  )
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const isProposal = item.type === 'proposal';
  const canDecide = item.status === 'pending';

  return (
    <div className="det-page">
      <button
        type="button"
        className="det-back-link"
        onClick={() => onBackToApplications(item.type)}
      >
        <ArrowLeft size={15} />
        <span>Назад к заявкам</span>
      </button>

      <div className="det-top-bar">
        <div>
          <h1 className="det-title">
            {isProposal ? 'Детали предложения темы' : 'Детали заявки на тему'}
          </h1>
          <p className="det-subtitle">
            № {item.numberCode} · подана {item.submittedDate}
          </p>
        </div>

        <div className="det-top-actions">
          <span className={`det-badge ${badgeClass}`}>
            <span className="det-badge-dot" />
            <span>{item.statusLabel}</span>
          </span>
        </div>
      </div>

      <div className="det-layout">
        <div className="det-main-col">
          <section className="det-card" aria-labelledby="det-student-heading">
            <h2 id="det-student-heading" className="det-card-title">
              Студент
            </h2>
            <div className="det-student-name-big">{item.studentFullName}</div>

            <div className="det-fields-grid">
              <div className="det-field">
                <span className="det-field-label">ФИО (полностью)</span>
                <span className="det-field-value">{item.studentFullName}</span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Группа</span>
                <span className="det-field-value">{item.group}</span>
              </div>
              {item.programCode && (
                <div className="det-field">
                  <span className="det-field-label">Направление</span>
                  <span className="det-field-value">{item.programCode}</span>
                </div>
              )}
              {item.studentEmail && (
                <div className="det-field">
                  <span className="det-field-label">Email студента</span>
                  <a
                    href={`mailto:${item.studentEmail}`}
                    className="det-email-link"
                  >
                    {item.studentEmail}
                  </a>
                </div>
              )}
            </div>
          </section>

          <section className="det-card" aria-labelledby="det-topic-heading">
            <h2 id="det-topic-heading" className="det-card-title">
              Тема ВКР
            </h2>
            <div className="det-field-label">
              {isProposal ? 'Предлагаемая тема' : 'Выбранная тема каталога'}
            </div>
            <p className="det-topic-body">{item.topicTitle}</p>

            {item.description && (
              <div className="det-extra-block">
                <div className="det-field-label">Описание</div>
                <p className="det-extra-text">{item.description}</p>
              </div>
            )}

            {item.motivation && (
              <div className="det-extra-block">
                <div className="det-field-label">Обоснование студента</div>
                <p className="det-extra-text">{item.motivation}</p>
              </div>
            )}

            <div className="det-topic-note">
              <Info size={15} className="det-topic-note-icon" />
              <span>
                {isProposal
                  ? `Собственная тема студента${
                      item.maxStudents && item.maxStudents > 1
                        ? ` (командная, мест: ${item.maxStudents})`
                        : ''
                    }`
                  : 'Заявка на существующую опубликованную тему каталога'}
              </span>
            </div>
          </section>

          {isProposal && item.participants.length > 0 && (
            <section className="det-card" aria-labelledby="det-team-heading">
              <h2 id="det-team-heading" className="det-card-title">
                Приглашённые участники команды ({item.participants.length})
              </h2>
              <ul className="det-participants-list">
                {item.participants.map((p) => (
                  <li key={p.student_id} className="det-participant-row">
                    <span>
                      <strong>{p.full_name}</strong> · {p.group_name}
                    </span>
                    <span className="det-participant-status">
                      {getInvitationStatusLabel(p.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            className="det-card"
            aria-labelledby="det-supervisor-heading"
          >
            <h2 id="det-supervisor-heading" className="det-card-title">
              {isProposal
                ? 'Желаемый научный руководитель'
                : 'Научный руководитель темы'}
            </h2>

            {item.supervisorFullName ? (
              <div className="det-supervisor-row">
                <div className="det-supervisor-left">
                  <div className="det-supervisor-avatar">
                    {supervisorInitials}
                  </div>
                  <div>
                    <div className="det-supervisor-name">
                      {item.supervisorFullName}
                    </div>
                    <div className="det-supervisor-sub">
                      {isProposal
                        ? 'Указан студентом как предпочтительный'
                        : 'Руководитель темы'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="det-field-value">
                {isProposal
                  ? 'Не указан — назначается при утверждении предложения'
                  : 'Руководитель не указан'}
              </p>
            )}
          </section>

          <section className="det-card" aria-labelledby="det-info-heading">
            <h2 id="det-info-heading" className="det-card-title">
              Информация о записи
            </h2>
            <div className="det-fields-grid">
              <div className="det-field">
                <span className="det-field-label">Дата подачи</span>
                <span className="det-field-value">
                  {formatDateTimeRu(item.createdAt)}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Номер</span>
                <span className="det-field-value">{item.numberCode}</span>
              </div>
              {item.expiresAt && (
                <div className="det-field">
                  <span className="det-field-label">Срок рассмотрения</span>
                  <span className="det-field-value">
                    {formatDateTimeRu(item.expiresAt)}
                  </span>
                </div>
              )}
              {item.decidedAt && (
                <div className="det-field">
                  <span className="det-field-label">Дата решения</span>
                  <span className="det-field-value">
                    {formatDateTimeRu(item.decidedAt)}
                  </span>
                </div>
              )}
              {item.category && (
                <div className="det-field">
                  <span className="det-field-label">Категория</span>
                  <span className="det-field-value">{item.category}</span>
                </div>
              )}
              <div className="det-field det-field--full">
                <span className="det-field-label">Комментарий к решению</span>
                <span className="det-field-value">
                  {item.decisionComment || '—'}
                </span>
              </div>
            </div>
          </section>
        </div>

        {summaryVisible && (
          <aside className="det-side-col" aria-label="Сводка заявки">
            <div className="det-card det-summary-card">
              <div className="det-summary-head">
                <h2 className="det-card-title det-card-title--no-border">
                  Сводка
                </h2>
                <button
                  type="button"
                  className="det-close-btn"
                  aria-label="Скрыть сводку"
                  onClick={() => setSummaryVisible(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="det-summary-block">
                <div className="det-field-label">Студент</div>
                <div className="det-summary-student">{item.studentName}</div>
              </div>

              <div className="det-summary-block det-summary-block--divider">
                <div className="det-field-label">Текущий статус</div>
                <div className="det-summary-status">
                  <span className={`det-badge ${badgeClass}`}>
                    <span className="det-badge-dot" />
                    <span>{item.statusLabel}</span>
                  </span>
                </div>
              </div>

              <div className="det-history-section">
                <h3 className="det-history-title">История</h3>
                <ul className="det-timeline">
                  {item.history.map((entry, idx) => (
                    <li
                      key={entry.id}
                      className={`det-timeline-item ${
                        idx === item.history.length - 1
                          ? 'det-timeline-item--last'
                          : ''
                      }`}
                    >
                      <span
                        className={`det-timeline-dot ${
                          entry.active ? 'det-timeline-dot--active' : ''
                        }`}
                      />
                      <div className="det-timeline-content">
                        <div className="det-timeline-label">{entry.title}</div>
                        <div className="det-timeline-time">
                          {entry.timeLabel}
                        </div>
                        {entry.comment && (
                          <div className="det-timeline-comment">
                            {entry.comment}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="det-summary-actions">
                {canDecide ? (
                  <button
                    type="button"
                    className="det-summary-primary"
                    onClick={() => onProceedToDecision(item.type, item.id)}
                  >
                    Перейти к решению
                  </button>
                ) : (
                  <div className="det-decided-note">
                    Решение по данной записи уже принято ({item.statusLabel}).
                  </div>
                )}
                <button
                  type="button"
                  className="det-summary-secondary"
                  onClick={() => onBackToApplications(item.type)}
                >
                  Назад к заявкам
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
