import React, { useState } from 'react';
import {
  ArrowLeft,
  Info,
  X,
} from 'lucide-react';
import {
  INITIAL_ZAVKAF_APPLICATIONS,
  type ApplicationStatusKey,
  type ZavkaApplicationItem,
} from './ZavkaApplicationsPage';
import './ZavkaApplicationDetailsPage.css';

export interface ZavkaApplicationDetailsPageProps {
  application?: ZavkaApplicationItem;
  onBackToApplications?: () => void;
  onProceedToDecision?: () => void;
  onOpenUserProfile?: (payload: {
    id: number;
    role: 'student' | 'nauchruk';
    name: string;
  }) => void;
  onStatusChanged?: (
    applicationId: number,
    nextStatus: ApplicationStatusKey,
    comment: string,
  ) => void;
}

const DETAILS_BADGE_MAP: Record<
  ApplicationStatusKey,
  { label: string; className: string }
> = {
  pending: {
    label: 'На согласовании',
    className: 'det-badge--pending',
  },
  approved: {
    label: 'Тема утверждена',
    className: 'det-badge--approved',
  },
  rework: {
    label: 'На доработке',
    className: 'det-badge--rework',
  },
  rejected: {
    label: 'Отклонена',
    className: 'det-badge--rejected',
  },
  no_data: {
    label: 'Нет данных',
    className: 'det-badge--nodata',
  },
};

export const ZavkaApplicationDetailsPage: React.FC<
  ZavkaApplicationDetailsPageProps
> = ({
  application = INITIAL_ZAVKAF_APPLICATIONS[0],
  onBackToApplications,
  onProceedToDecision,
  onOpenUserProfile,
  onStatusChanged,
}) => {
  const [currentApp, setCurrentApp] =
    useState<ZavkaApplicationItem>(application);
  const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
  const [decisionStatus, setDecisionStatus] =
    useState<ApplicationStatusKey>('approved');
  const [decisionComment, setDecisionComment] = useState(
    application.comment === '—' ? '' : application.comment,
  );
  const [summaryVisible, setSummaryVisible] = useState(true);

  const badge = DETAILS_BADGE_MAP[currentApp.status];

  const supervisorInitials = (
    currentApp.supervisorTitle ??
    currentApp.supervisorName ??
    'НР'
  )
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleSaveDecision = (e: React.FormEvent) => {
    e.preventDefault();
    const nextComment = decisionComment.trim() || '—';
    const nextHistoryTitle =
      decisionStatus === 'approved'
        ? 'Тема утверждена заведующим'
        : decisionStatus === 'rework'
          ? 'Отправлена на доработку'
          : decisionStatus === 'rejected'
            ? 'Заявка отклонена'
            : 'На согласовании';

    const updated: ZavkaApplicationItem = {
      ...currentApp,
      status: decisionStatus,
      comment: nextComment,
      stageLabel: nextHistoryTitle,
      history: [
        {
          id: `hist-${Date.now()}`,
          title: nextHistoryTitle,
          timeLabel: 'Сегодня, только что',
          active: true,
        },
        ...currentApp.history.map((h) => ({ ...h, active: false })),
      ],
    };

    setCurrentApp(updated);
    onStatusChanged?.(currentApp.id, decisionStatus, nextComment);
    setIsDecisionModalOpen(false);
  };

  return (
    <div className="det-page">
      <button
        type="button"
        className="det-back-link"
        onClick={onBackToApplications}
      >
        <ArrowLeft size={15} />
        <span>Назад к заявкам</span>
      </button>

      <div className="det-top-bar">
        <div>
          <h1 className="det-title">Детали заявки</h1>
          <p className="det-subtitle">
            Заявка № {currentApp.numberCode} · подана {currentApp.submittedDate}
          </p>
        </div>

        <div className="det-top-actions">
          <span className={`det-badge ${badge.className}`}>
            <span className="det-badge-dot" />
            <span>{badge.label}</span>
          </span>


        </div>
      </div>

      <div className="det-layout">
        <div className="det-main-col">
          <section className="det-card" aria-labelledby="det-student-heading">
            <h2 id="det-student-heading" className="det-card-title">
              Студент
            </h2>
            <div className="det-student-name-big">
              {onOpenUserProfile ? (
                <button
                  type="button"
                  className="det-student-name-btn"
                  onClick={() =>
                    onOpenUserProfile({
                      id: currentApp.studentId,
                      role: 'student',
                      name: currentApp.studentFullName,
                    })
                  }
                >
                  {currentApp.studentFullName}
                </button>
              ) : (
                currentApp.studentFullName
              )}
            </div>

            <div className="det-fields-grid">
              <div className="det-field">
                <span className="det-field-label">ФИО (полностью)</span>
                <span className="det-field-value">
                  {currentApp.studentFullName}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Группа</span>
                <span className="det-field-value">{currentApp.group}</span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Направление</span>
                <span className="det-field-value">
                  {currentApp.directionFull}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Форма обучения</span>
                <span className="det-field-value">{currentApp.studyForm}</span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Email студента</span>
                <a
                  href={`mailto:${currentApp.studentEmail}`}
                  className="det-email-link"
                >
                  {currentApp.studentEmail}
                </a>
              </div>
            </div>
          </section>

          <section className="det-card" aria-labelledby="det-topic-heading">
            <h2 id="det-topic-heading" className="det-card-title">
              Тема ВКР
            </h2>
            <div className="det-field-label">Предлагаемая тема</div>
            <p className="det-topic-body">{currentApp.topicTitle}</p>
            <div className="det-topic-note">
              <Info size={15} className="det-topic-note-icon" />
              <span>{currentApp.topicOriginNote}</span>
            </div>
          </section>

          <section
            className="det-card"
            aria-labelledby="det-supervisor-heading"
          >
            <h2 id="det-supervisor-heading" className="det-card-title">
              Научный руководитель
            </h2>

            {currentApp.supervisorTitle ? (
              <div className="det-supervisor-row">
                <div className="det-supervisor-left">
                  <div className="det-supervisor-avatar">
                    {supervisorInitials}
                  </div>
                  <div>
                    {onOpenUserProfile && currentApp.supervisorId ? (
                      <button
                        type="button"
                        className="det-supervisor-link"
                        onClick={() =>
                          onOpenUserProfile({
                            id: currentApp.supervisorId!,
                            role: 'nauchruk',
                            name: currentApp.supervisorTitle!,
                          })
                        }
                      >
                        {currentApp.supervisorTitle}
                      </button>
                    ) : (
                      <div className="det-supervisor-name">
                        {currentApp.supervisorTitle}
                      </div>
                    )}
                    <div className="det-supervisor-sub">
                      {currentApp.supervisorLoad?.split('·')[0]?.trim() ||
                        'Научный руководитель'}
                    </div>
                  </div>
                </div>

                <div className="det-supervisor-load">
                  {currentApp.supervisorLoad?.split('·')[1]?.trim() || ''}
                </div>
              </div>
            ) : (
              <p className="det-field-value">Руководитель ещё не назначен</p>
            )}
          </section>

          <section className="det-card" aria-labelledby="det-info-heading">
            <h2 id="det-info-heading" className="det-card-title">
              Информация о заявке
            </h2>
            <div className="det-fields-grid">
              <div className="det-field">
                <span className="det-field-label">Дата подачи</span>
                <span className="det-field-value">
                  {currentApp.submittedDate}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Номер заявки</span>
                <span className="det-field-value">
                  {currentApp.numberCode}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Текущий этап</span>
                <span className="det-field-value">
                  {currentApp.stageLabel}
                </span>
              </div>
              <div className="det-field">
                <span className="det-field-label">Срок рассмотрения</span>
                <span className="det-field-value">
                  {currentApp.deadlineDate}
                </span>
              </div>
              <div className="det-field det-field--full">
                <span className="det-field-label">Комментарий</span>
                <span className="det-field-value">{currentApp.comment}</span>
              </div>
            </div>
          </section>
        </div>

        {summaryVisible && (
          <aside className="det-side-col" aria-label="Сводка заявки">
            <div className="det-card det-summary-card">
              <div className="det-summary-head">
                <h2 className="det-card-title det-card-title--no-border">
                  Сводка заявки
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
                <div className="det-summary-student">
                  {currentApp.studentName}
                </div>
              </div>

              <div className="det-summary-block det-summary-block--divider">
                <div className="det-field-label">Текущий статус</div>
                <div className="det-summary-status">
                  <span className={`det-badge ${badge.className}`}>
                    <span className="det-badge-dot" />
                    <span>{badge.label}</span>
                  </span>
                </div>
              </div>

              <div className="det-history-section">
                <h3 className="det-history-title">История изменений</h3>
                <ul className="det-timeline">
                  {currentApp.history.map((entry, idx) => (
                    <li
                      key={entry.id}
                      className={`det-timeline-item ${
                        idx === currentApp.history.length - 1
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
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="det-summary-actions">
<button
                  type="button"
                  className="det-summary-primary"
                  onClick={() => {
                    if (onProceedToDecision) {
                      onProceedToDecision();
                    } else {
                      setIsDecisionModalOpen(true);
                    }
                  }}
                >
                  Перейти к решению
                </button>
                <button
                  type="button"
                  className="det-summary-secondary"
                  onClick={onBackToApplications}
                >
                  Назад к заявкам
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {isDecisionModalOpen && (
        <div
          className="det-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="det-modal-title"
          onClick={() => setIsDecisionModalOpen(false)}
        >
          <form
            className="det-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveDecision}
          >
            <div className="det-modal-header">
              <h2 id="det-modal-title" className="det-modal-title">
                Решение по заявке № {currentApp.numberCode}
              </h2>
              <button
                type="button"
                className="det-close-btn"
                aria-label="Закрыть окно решения"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="det-modal-body">
              <div className="det-field">
                <span className="det-field-label">Студент и тема</span>
                <span className="det-field-value">
                  {currentApp.studentFullName} — {currentApp.topicTitle}
                </span>
              </div>

              <label className="det-modal-field">
                <span className="det-field-label">Новое решение</span>
                <select
                  className="det-modal-select"
                  value={decisionStatus}
                  onChange={(e) =>
                    setDecisionStatus(e.target.value as ApplicationStatusKey)
                  }
                >
                  <option value="approved">Утвердить тему ВКР</option>
                  <option value="rework">Отправить на доработку</option>
                  <option value="rejected">Отклонить заявку</option>
                  <option value="pending">Оставить на согласовании</option>
                </select>
              </label>

              <label className="det-modal-field">
                <span className="det-field-label">Комментарий кафедры</span>
                <textarea
                  rows={4}
                  className="det-modal-textarea"
                  placeholder="Укажите комментарий или причину решения..."
                  value={decisionComment}
                  onChange={(e) => setDecisionComment(e.target.value)}
                />
              </label>
            </div>

            <div className="det-modal-footer">
              <button
                type="button"
                className="det-summary-secondary"
                onClick={() => setIsDecisionModalOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="det-primary-btn">
                Сохранить решение
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};