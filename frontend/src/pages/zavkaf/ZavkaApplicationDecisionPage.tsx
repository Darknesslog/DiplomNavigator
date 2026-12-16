import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, RotateCcw, X } from 'lucide-react';
import { APP_ROUTES } from '../../app/routes';
import {
  approveDepartmentReservation,
  decideDepartmentTopicProposal,
  fetchDepartmentBookingRequests,
  fetchDepartmentSupervisorsDirectory,
  fetchDepartmentTopicProposals,
  fetchTopicProposalSupervisors,
  rejectDepartmentReservation,
  type TopicProposalSupervisorOption,
} from '../../shared/api/department';
import {
  buildSupervisorNameMap,
  getRequestStatusBadgeClass,
  mapBookingRequestToItem,
  mapTopicProposalToItem,
  type DepartmentRequestItem,
  type DepartmentRequestType,
} from './zavkafHelpers';
import './ZavkaApplicationDecisionPage.css';

export interface ZavkaApplicationDecisionPageProps {
  onBackToDetails: (type: DepartmentRequestType, id: number) => void;
  onDecisionCompleted: (type: DepartmentRequestType, id: number) => void;
}

export const ZavkaApplicationDecisionPage: React.FC<
  ZavkaApplicationDecisionPageProps
> = ({ onBackToDetails, onDecisionCompleted }) => {
  const [searchParams] = useSearchParams();
  const rawType = searchParams.get('type');
  const rawId = searchParams.get('id');

  const requestType: DepartmentRequestType | null =
    rawType === 'application' || rawType === 'proposal' ? rawType : null;
  const parsedId = rawId ? Number(rawId) : NaN;
  const requestId =
    Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const [item, setItem] = useState<DepartmentRequestItem | null>(null);
  const [proposalSupervisors, setProposalSupervisors] = useState<
    TopicProposalSupervisorOption[]
  >([]);
  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string>('');
  const [approveComment, setApproveComment] = useState('');
  const [increaseLimit, setIncreaseLimit] = useState(false);

  const [rejectReason, setRejectReason] = useState('');
  const [rejectTouched, setRejectTouched] = useState(false);

  const [reworkReason, setReworkReason] = useState('');
  const [reworkTouched, setReworkTouched] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchRecord = useCallback(async (): Promise<{
    item: DepartmentRequestItem | null;
    supervisors: TopicProposalSupervisorOption[];
    defaultSupervisorId: string;
    notFound: boolean;
    error: string | null;
  }> => {
    if (!requestType || !requestId) {
      return {
        item: null,
        supervisors: [],
        defaultSupervisorId: '',
        notFound: true,
        error: null,
      };
    }

    try {
      if (requestType === 'application') {
        const [bookings, supervisors] = await Promise.all([
          fetchDepartmentBookingRequests(),
          fetchDepartmentSupervisorsDirectory().catch(() => []),
        ]);
        const found = bookings.find((row) => row.id === requestId);
        if (!found) {
          return {
            item: null,
            supervisors: [],
            defaultSupervisorId: '',
            notFound: true,
            error: null,
          };
        }
        const supervisorNames = buildSupervisorNameMap(supervisors);
        return {
          item: mapBookingRequestToItem(found, supervisorNames),
          supervisors: [],
          defaultSupervisorId: '',
          notFound: false,
          error: null,
        };
      }

      const [proposals, supOptions] = await Promise.all([
        fetchDepartmentTopicProposals(),
        fetchTopicProposalSupervisors(requestId).catch(() => []),
      ]);
      const found = proposals.find((row) => row.id === requestId);
      if (!found) {
        return {
          item: null,
          supervisors: [],
          defaultSupervisorId: '',
          notFound: true,
          error: null,
        };
      }
      const preferred =
        found.preferred_supervisor_id &&
        supOptions.some((s) => s.supervisor_id === found.preferred_supervisor_id)
          ? String(found.preferred_supervisor_id)
          : supOptions[0]
            ? String(supOptions[0].supervisor_id)
            : '';
      return {
        item: mapTopicProposalToItem(found),
        supervisors: supOptions,
        defaultSupervisorId: preferred,
        notFound: false,
        error: null,
      };
    } catch (error: unknown) {
      return {
        item: null,
        supervisors: [],
        defaultSupervisorId: '',
        notFound: false,
        error:
          error instanceof Error
            ? error.message
            : 'Не удалось загрузить данные для принятия решения.',
      };
    }
  }, [requestType, requestId]);

  const applyRecord = useCallback(
    (result: Awaited<ReturnType<typeof fetchRecord>>) => {
      setItem(result.item);
      setProposalSupervisors(result.supervisors);
      setSelectedSupervisorId(result.defaultSupervisorId);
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
      <div className="dec-page">
        <button
          type="button"
          className="dec-back-link"
          onClick={() => onBackToDetails(requestType, requestId)}
        >
          <ArrowLeft size={15} />
          <span>Назад к деталям</span>
        </button>
        <div className="dec-card">Загрузка данных...</div>
      </div>
    );
  }

  if (loadError || !item) {
    return (
      <div className="dec-page">
        <button
          type="button"
          className="dec-back-link"
          onClick={() => onBackToDetails(requestType, requestId)}
        >
          <ArrowLeft size={15} />
          <span>Назад к деталям</span>
        </button>
        <div className="dec-error-banner" role="alert">
          <span>{loadError || 'Не удалось загрузить запись.'}</span>
          <button
            type="button"
            className="dec-retry-btn"
            onClick={() => void handleRetry()}
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  const isProposal = item.type === 'proposal';
  const isPending = item.status === 'pending';
  const badgeClass = getRequestStatusBadgeClass(item.status, 'dec-badge');
  const hasRejectReason = rejectReason.trim().length > 0;
  const showRejectValidation = rejectTouched && !hasRejectReason;
  const hasReworkReason = reworkReason.trim().length > 0;
  const showReworkValidation = reworkTouched && !hasReworkReason;

  const handleApprove = async () => {
    if (!isPending) return;
    setSubmitError(null);

    if (isProposal) {
      const supId = Number(selectedSupervisorId);
      if (!supId) {
        setSubmitError(
          'Выберите научного руководителя для утверждения предложения темы.',
        );
        return;
      }

      setIsSubmitting(true);
      try {
        await decideDepartmentTopicProposal(item.id, {
          decision: 'approved',
          supervisor_id: supId,
          comment: approveComment.trim() || null,
          increase_supervisor_limit: increaseLimit,
        });
        onDecisionCompleted(item.type, item.id);
      } catch (error: unknown) {
        setSubmitError(
          error instanceof Error
            ? error.message
            : 'Не удалось утвердить предложение темы.',
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await approveDepartmentReservation(item.id, {
        comment: approveComment.trim() || null,
        increase_supervisor_limit: increaseLimit,
      });
      onDecisionCompleted(item.type, item.id);
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error ? error.message : 'Не удалось одобрить заявку.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!isPending || !isProposal) return;
    setReworkTouched(true);
    setSubmitError(null);
    if (!hasReworkReason) return;

    setIsSubmitting(true);
    try {
      await decideDepartmentTopicProposal(item.id, {
        decision: 'changes_requested',
        comment: reworkReason.trim(),
      });
      onDecisionCompleted(item.type, item.id);
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Не удалось отправить предложение на доработку.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!isPending) return;
    setRejectTouched(true);
    setSubmitError(null);
    if (!hasRejectReason) return;

    setIsSubmitting(true);
    try {
      if (isProposal) {
        await decideDepartmentTopicProposal(item.id, {
          decision: 'rejected',
          comment: rejectReason.trim(),
        });
      } else {
        await rejectDepartmentReservation(item.id, {
          comment: rejectReason.trim(),
        });
      }
      onDecisionCompleted(item.type, item.id);
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Не удалось отклонить обращение.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="dec-page">
      <button
        type="button"
        className="dec-back-link"
        onClick={() => onBackToDetails(item.type, item.id)}
      >
        <ArrowLeft size={15} />
        <span>Назад к деталям</span>
      </button>

      <div className="dec-top-bar">
        <div>
          <h1 className="dec-title">
            {isProposal
              ? 'Решение по предложению темы'
              : 'Решение по заявке на тему'}
          </h1>
          <p className="dec-subtitle">
            № {item.numberCode} · {item.studentName} · подана{' '}
            {item.submittedDate}
          </p>
        </div>

        <span className={`dec-badge ${badgeClass}`}>
          <span className="dec-badge-dot" />
          <span>{item.statusLabel}</span>
        </span>
      </div>

      <section className="dec-card" aria-labelledby="dec-summary-title">
        <h2 id="dec-summary-title" className="dec-card-title">
          Сводка
        </h2>

        <div className="dec-summary-grid">
          <div className="dec-summary-col">
            <span className="dec-label">Студент</span>
            <strong className="dec-value-strong">{item.studentFullName}</strong>
            <span className="dec-muted-small">{item.group}</span>
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">Тип обращения</span>
            <strong className="dec-value-strong">
              {isProposal ? 'Предложение темы' : 'Заявка на тему каталога'}
            </strong>
            {item.programCode && (
              <span className="dec-muted-small">{item.programCode}</span>
            )}
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">
              {isProposal ? 'Желаемый руководитель' : 'Научный руководитель'}
            </span>
            {item.supervisorName ? (
              <span className="dec-link-like">{item.supervisorFullName}</span>
            ) : (
              <span className="dec-value-strong">—</span>
            )}
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">Дата подачи</span>
            <strong className="dec-value-strong">{item.submittedDate}</strong>
          </div>
        </div>

        <div className="dec-topic-block">
          <span className="dec-label">Тема ВКР</span>
          <p className="dec-topic-title">{item.topicTitle}</p>
        </div>
      </section>

      {submitError && (
        <div className="dec-error-banner" role="alert">
          <span>{submitError}</span>
        </div>
      )}

      {!isPending ? (
        <section className="dec-card">
          <h2 className="dec-card-title">Решение уже принято</h2>
          <p className="dec-option-desc">
            Текущий статус: <strong>{item.statusLabel}</strong>.
            {item.decisionComment
              ? ` Комментарий: ${item.decisionComment}`
              : ''}
          </p>
        </section>
      ) : (
        <section className="dec-card" aria-labelledby="dec-head-title">
          <h2
            id="dec-head-title"
            className="dec-card-title dec-card-title--bordered"
          >
            Решение заведующего кафедрой
          </h2>

          <div
            className={`dec-actions-grid ${
              isProposal ? 'dec-actions-grid--three' : ''
            }`}
          >
            <article className="dec-option-card dec-option-card--approve">
              <div className="dec-option-content">
                <div className="dec-option-head">
                  <span className="dec-option-icon dec-option-icon--approve">
                    <Check size={15} strokeWidth={2.5} />
                  </span>
                  <h3 className="dec-option-title">
                    {isProposal ? 'Утвердить предложение' : 'Одобрить заявку'}
                  </h3>
                </div>

                <p className="dec-option-desc">
                  {isProposal
                    ? 'Будет создана и опубликована новая тема ВКР, студент и подтвердившие участие одногруппники будут закреплены за выбранным руководителем.'
                    : 'Студент будет закреплён за темой ВКР, остальные его ожидающие заявки будут отозваны.'}
                </p>

                {isProposal && (
                  <div className="dec-field-group">
                    <label
                      htmlFor="dec-supervisor-select"
                      className="dec-reason-label"
                    >
                      Назначаемый руководитель{' '}
                      <span className="dec-required">*</span>
                    </label>
                    {proposalSupervisors.length === 0 ? (
                      <p className="dec-validation-msg" role="alert">
                        Нет доступных руководителей, ведущих направление этого
                        предложения.
                      </p>
                    ) : (
                      <select
                        id="dec-supervisor-select"
                        className="dec-select"
                        value={selectedSupervisorId}
                        onChange={(e) =>
                          setSelectedSupervisorId(e.target.value)
                        }
                      >
                        <option value="">Выберите руководителя...</option>
                        {proposalSupervisors.map((sup) => (
                          <option
                            key={sup.supervisor_id}
                            value={sup.supervisor_id}
                          >
                            {sup.full_name}
                            {sup.academic_degree
                              ? ` · ${sup.academic_degree}`
                              : ''}
                            {sup.position ? ` (${sup.position})` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="dec-field-group">
                  <label
                    htmlFor="dec-approve-comment"
                    className="dec-reason-label"
                  >
                    Комментарий (необязательно)
                  </label>
                  <textarea
                    id="dec-approve-comment"
                    rows={3}
                    className="dec-textarea"
                    placeholder="Комментарий к одобрению..."
                    value={approveComment}
                    onChange={(e) => setApproveComment(e.target.value)}
                  />
                </div>

                <label className="dec-checkbox-row">
                  <input
                    type="checkbox"
                    checked={increaseLimit}
                    onChange={(e) => setIncreaseLimit(e.target.checked)}
                  />
                  <span>
                    Повысить лимит научного руководителя при необходимости
                  </span>
                </label>
              </div>

              <button
                type="button"
                className="dec-approve-btn"
                disabled={
                  isSubmitting ||
                  (isProposal && proposalSupervisors.length === 0)
                }
                onClick={() => void handleApprove()}
              >
                <Check size={16} strokeWidth={2.5} />
                <span>
                  {isSubmitting
                    ? 'Сохранение...'
                    : isProposal
                      ? 'Утвердить предложение'
                      : 'Одобрить заявку'}
                </span>
              </button>
            </article>

            {isProposal && (
              <article className="dec-option-card dec-option-card--rework">
                <div className="dec-option-content">
                  <div className="dec-option-head">
                    <span className="dec-option-icon dec-option-icon--rework">
                      <RotateCcw size={15} strokeWidth={2.5} />
                    </span>
                    <h3 className="dec-option-title">Отправить на доработку</h3>
                  </div>

                  <p className="dec-option-desc">
                    Предложение вернётся студенту в статусе «На доработке» с
                    указанным замечанием. Студент сможет исправить формулировку
                    и отправить предложение повторно.
                  </p>

                  <div className="dec-reason-head">
                    <label
                      htmlFor="dec-rework-reason"
                      className="dec-reason-label"
                    >
                      Замечания к доработке{' '}
                      <span className="dec-required">*</span>
                    </label>
                    <span className="dec-required-hint">Обязательное поле</span>
                  </div>

                  <textarea
                    id="dec-rework-reason"
                    rows={4}
                    className={`dec-textarea ${
                      showReworkValidation ? 'dec-textarea--invalid' : ''
                    }`}
                    placeholder="Укажите, что студенту нужно уточнить или исправить..."
                    value={reworkReason}
                    onChange={(e) => {
                      setReworkReason(e.target.value);
                      if (!reworkTouched) setReworkTouched(true);
                    }}
                    onBlur={() => setReworkTouched(true)}
                  />

                  {showReworkValidation && (
                    <p className="dec-validation-msg" role="alert">
                      Укажите замечания к доработке, чтобы продолжить.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className={`dec-rework-btn ${
                    hasReworkReason ? 'dec-rework-btn--active' : ''
                  }`}
                  disabled={isSubmitting}
                  onClick={() => void handleRequestChanges()}
                >
                  <RotateCcw size={16} strokeWidth={2.5} />
                  <span>
                    {isSubmitting ? 'Сохранение...' : 'На доработку'}
                  </span>
                </button>
              </article>
            )}

            <article className="dec-option-card dec-option-card--reject">
              <div className="dec-option-content">
                <div className="dec-option-head">
                  <span className="dec-option-icon dec-option-icon--reject">
                    <X size={15} strokeWidth={2.5} />
                  </span>
                  <h3 className="dec-option-title">
                    {isProposal ? 'Отклонить предложение' : 'Отклонить заявку'}
                  </h3>
                </div>

                <p className="dec-option-desc">
                  {isProposal
                    ? 'Предложение темы будет отклонено с указанной причиной, приглашения в команду будут отменены, а студент получит уведомление.'
                    : 'Заявка будет отклонена с указанной причиной. Студент получит уведомление о решении.'}
                </p>

                <div className="dec-reason-head">
                  <label
                    htmlFor="dec-reject-reason"
                    className="dec-reason-label"
                  >
                    Причина отклонения <span className="dec-required">*</span>
                  </label>
                  <span className="dec-required-hint">Обязательное поле</span>
                </div>

                <textarea
                  id="dec-reject-reason"
                  rows={4}
                  className={`dec-textarea ${
                    showRejectValidation ? 'dec-textarea--invalid' : ''
                  }`}
                  placeholder="Укажите причину отклонения..."
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    if (!rejectTouched) setRejectTouched(true);
                  }}
                  onBlur={() => setRejectTouched(true)}
                />

                {showRejectValidation && (
                  <p className="dec-validation-msg" role="alert">
                    Укажите причину отклонения, чтобы продолжить.
                  </p>
                )}
              </div>

              <button
                type="button"
                className={`dec-reject-btn ${
                  hasRejectReason ? 'dec-reject-btn--active' : ''
                }`}
                disabled={isSubmitting}
                onClick={() => void handleReject()}
              >
                <X size={16} strokeWidth={2.5} />
                <span>
                  {isSubmitting
                    ? 'Сохранение...'
                    : isProposal
                      ? 'Отклонить предложение'
                      : 'Отклонить заявку'}
                </span>
              </button>
            </article>
          </div>
        </section>
      )}

      <div className="dec-bottom-bar">
        <button
          type="button"
          className="dec-cancel-btn"
          disabled={isSubmitting}
          onClick={() => onBackToDetails(item.type, item.id)}
        >
          Отмена
        </button>

        <button
          type="button"
          className="dec-return-link"
          disabled={isSubmitting}
          onClick={() => onBackToDetails(item.type, item.id)}
        >
          Вернуться к деталям
        </button>
      </div>
    </div>
  );
};
