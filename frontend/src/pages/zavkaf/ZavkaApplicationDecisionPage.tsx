import React, { useState } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import {
  INITIAL_ZAVKAF_APPLICATIONS,
  type ApplicationStatusKey,
  type ZavkaApplicationItem,
} from './ZavkaApplicationsPage';
import './ZavkaApplicationDecisionPage.css';

export interface ZavkaApplicationDecisionPageProps {
  application?: ZavkaApplicationItem;
  onBackToDetails?: () => void;
  onDecisionCompleted?: (
    applicationId: number,
    nextStatus: ApplicationStatusKey,
    comment: string,
  ) => void;
}

const DECISION_STATUS_META: Record<
  ApplicationStatusKey,
  { label: string; className: string }
> = {
  pending: { label: 'На согласовании', className: 'dec-badge--pending' },
  approved: { label: 'Тема утверждена', className: 'dec-badge--approved' },
  rework: { label: 'На доработке', className: 'dec-badge--rework' },
  rejected: { label: 'Отклонена', className: 'dec-badge--rejected' },
  no_data: { label: 'Нет данных', className: 'dec-badge--nodata' },
};

export const ZavkaApplicationDecisionPage: React.FC<
  ZavkaApplicationDecisionPageProps
> = ({
  application = INITIAL_ZAVKAF_APPLICATIONS[0],
  onBackToDetails,
  onDecisionCompleted,
}) => {
  const [rejectReason, setRejectReason] = useState('');
  const [rejectTouched, setRejectTouched] = useState(false);

  const badge = DECISION_STATUS_META[application.status];
  const hasRejectReason = rejectReason.trim().length > 0;
  const showRejectValidation = rejectTouched && !hasRejectReason;

  const handleApprove = () => {
    onDecisionCompleted?.(
      application.id,
      'approved',
      'Заявка одобрена и тема утверждена заведующим кафедрой.',
    );
  };

  const handleReject = () => {
    setRejectTouched(true);
    if (!hasRejectReason) return;

    onDecisionCompleted?.(application.id, 'rejected', rejectReason.trim());
  };

  return (
    <div className="dec-page">
      <button
        type="button"
        className="dec-back-link"
        onClick={onBackToDetails}
      >
        <ArrowLeft size={15} />
        <span>Назад к заявке</span>
      </button>

      <div className="dec-top-bar">
        <div>
          <h1 className="dec-title">Решение по заявке</h1>
          <p className="dec-subtitle">
            Заявка № {application.numberCode} · {application.studentName} ·
            подана {application.submittedDate}
          </p>
        </div>

        <span className={`dec-badge ${badge.className}`}>
          <span className="dec-badge-dot" />
          <span>{badge.label}</span>
        </span>
      </div>

      <section className="dec-card" aria-labelledby="dec-summary-title">
        <h2 id="dec-summary-title" className="dec-card-title">
          Сводка заявки
        </h2>

        <div className="dec-summary-grid">
          <div className="dec-summary-col">
            <span className="dec-label">Студент</span>
            <strong className="dec-value-strong">
              {application.studentFullName}
            </strong>
            <span className="dec-muted-small">{application.group}</span>
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">Направление</span>
            <strong className="dec-value-strong">
              {application.directionFull.replace(/[«»]/g, '')}
            </strong>
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">Научный руководитель</span>
            {application.supervisorName ? (
              <span className="dec-link-like">{application.supervisorName}</span>
            ) : (
              <span className="dec-value-strong">—</span>
            )}
          </div>

          <div className="dec-summary-col">
            <span className="dec-label">Дата подачи</span>
            <strong className="dec-value-strong">
              {application.submittedDate}
            </strong>
          </div>
        </div>

        <div className="dec-topic-block">
          <span className="dec-label">Предлагаемая тема ВКР</span>
          <p className="dec-topic-title">{application.topicTitle}</p>
        </div>
      </section>

      <section className="dec-card" aria-labelledby="dec-head-title">
        <h2 id="dec-head-title" className="dec-card-title dec-card-title--bordered">
          Решение заведующего
        </h2>

        <div className="dec-actions-grid">
          <article className="dec-option-card dec-option-card--approve">
            <div className="dec-option-content">
              <div className="dec-option-head">
                <span className="dec-option-icon dec-option-icon--approve">
                  <Check size={15} strokeWidth={2.5} />
                </span>
                <h3 className="dec-option-title">Одобрить заявку</h3>
              </div>

              <p className="dec-option-desc">
                Тема будет утверждена, студент получит уведомление о назначении
                руководителя. После одобрения статус заявки изменится на «Тема
                утверждена».
              </p>
            </div>

            <button
              type="button"
              className="dec-approve-btn"
              onClick={handleApprove}
            >
              <Check size={16} strokeWidth={2.5} />
              <span>Одобрить заявку</span>
            </button>
          </article>

          <article className="dec-option-card dec-option-card--reject">
            <div className="dec-option-content">
              <div className="dec-option-head">
                <span className="dec-option-icon dec-option-icon--reject">
                  <X size={15} strokeWidth={2.5} />
                </span>
                <h3 className="dec-option-title">Отклонить заявку</h3>
              </div>

              <p className="dec-option-desc">
                Заявка будет возвращена студенту с указанием причины. Студент
                сможет скорректировать данные и подать заявку повторно.
              </p>

              <div className="dec-reason-head">
                <label htmlFor="dec-reject-reason" className="dec-reason-label">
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
                placeholder="Например, тема не соответствует направлению подготовки или перегруженность руководителя"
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
              onClick={handleReject}
            >
              <X size={16} strokeWidth={2.5} />
              <span>Отклонить заявку</span>
            </button>
          </article>
        </div>
      </section>

      <div className="dec-bottom-bar">
        <button
          type="button"
          className="dec-cancel-btn"
          onClick={onBackToDetails}
        >
          Отмена
        </button>

        <button
          type="button"
          className="dec-return-link"
          onClick={onBackToDetails}
        >
          Вернуться к деталям
        </button>
      </div>
    </div>
  );
};