// src/pages/supervisor/SupervisorTopicsApplicationsPage.tsx
import React, { useEffect, useState } from 'react';
import {
  decideApplication,
  fetchSupervisorApplications,
} from '../../shared/api/applications';
import type { Application } from '../../entities/application/types';
import './SupervisorTopicsApplicationsPage.css';

export const SupervisorTopicsApplicationsPage: React.FC<{ department?: boolean }> = ({
  department = false,
}) => {
  const [apps, setApps] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [decision, setDecision] = useState<{ id: number; approve: boolean } | null>(null);
  const [comment, setComment] = useState('');

  useEffect(() => {
    let active = true;
    fetchSupervisorApplications(department)
      .then(items => { if (active) setApps(items); })
      .catch(() => { if (active) setError('Не удалось загрузить заявки'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [department]);

  const handleDecision = async (id: number, approve: boolean, explanation = '') => {
    setSaving(true);
    setError('');
    try {
      await decideApplication(id, approve, explanation, department);
      setDecision(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось принять решение');
    } finally {
      try {
        setApps(await fetchSupervisorApplications(department));
      } catch {
        setError(previous => previous || 'Не удалось обновить список заявок');
      }
      setSaving(false);
    }
  };

  const chooseDecision = (id: number, approve: boolean) => {
    if (department || !approve) {
      setComment('');
      setDecision({ id, approve });
    } else {
      void handleDecision(id, approve);
    }
  };

  if (isLoading) {
    return <div>Загрузка заявок...</div>;
  }

  return (
    <div>
      <div className="supervisor-header">
        <h1 className="supervisor-title">Заявки студентов</h1>
      </div>
      {error && <p role="alert">{error}</p>}
      {!error && apps.length === 0 && <p>Заявок пока нет.</p>}
      <div className="applications-list">
        {apps.map((app) => (
          <div key={app.id} className="application-card">
            <div className="app-header">
              <div>
                <div className="app-student">{app.student_name}</div>
                <div className="app-group">Группа {app.student_group}</div>
              </div>
              {app.status === "pending" && (
                <span className="progress-pill">Ожидает решения</span>
              )}
              {app.status === "approved" && (
                <span
                  className="progress-pill"
                  style={{ backgroundColor: "#ECFDF5", color: "#047857" }}
                >
                  Одобрено
                </span>
              )}
              {app.status === "rejected" && (
                <span
                  className="progress-pill"
                  style={{ backgroundColor: "#FBEFEC", color: "#9B3F39" }}
                >
                  Отклонено
                </span>
              )}
              {app.status === "withdrawn" && <span className="progress-pill">Отозвана</span>}
              {app.status === "expired" && <span className="progress-pill">Истекла</span>}
            </div>

            <div className="app-topic">{app.topic_title}</div>

            {app.status === "pending" && (
              <div className="app-actions">
                <button
                  className="btn-approve"
                  disabled={saving}
                  onClick={() => chooseDecision(app.id, true)}
                >
                  ✓ Одобрить
                </button>
                <button
                  className="btn-reject"
                  disabled={saving}
                  onClick={() => chooseDecision(app.id, false)}
                >
                  Отклонить
                </button>
              </div>
            )}
            {decision?.id === app.id && app.status === 'pending' && (
              <form onSubmit={event => {
                event.preventDefault();
                void handleDecision(decision.id, decision.approve, comment.trim());
              }}>
                <label>
                  {decision.approve ? 'Комментарий к решению' : 'Причина отказа'}
                  <textarea value={comment} onChange={event => setComment(event.target.value)}
                    required={!decision.approve} maxLength={2000} />
                </label>
                <button type="submit" disabled={saving || (!decision.approve && !comment.trim())}>Подтвердить</button>
                <button type="button" disabled={saving} onClick={() => setDecision(null)}>Отмена</button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
