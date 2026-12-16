import React from 'react';
import { FileBarChart2 } from 'lucide-react';
import './ZavkaReportsPage.css';

export interface ZavkaReportsPageProps {
  onNavigate?: (page: string) => void;
}

/**
 * Временная заглушка раздела «Отчёты» кабинета заведующего кафедрой
 * до реализации бизнес-логики и соответствующих backend-эндпоинтов.
 */
export const ZavkaReportsPage: React.FC<ZavkaReportsPageProps> = ({
  onNavigate,
}) => {
  return (
    <div className="zk-stub-page">
      <div className="zk-stub-header">
        <h1 className="zk-stub-title">Отчёты кафедры</h1>
        <p className="zk-stub-subtitle">
          Сводная отчётность по распределению тем и нагрузке руководителей
        </p>
      </div>

      <section className="zk-stub-card" aria-label="Временная заглушка раздела Отчёты">
        <span className="zk-stub-badge">
          <FileBarChart2 size={14} />
          <span>Временная заглушка · В разработке</span>
        </span>
        <h2 className="zk-stub-card-title">
          Раздел «Отчёты» находится в разработке
        </h2>
        <p className="zk-stub-card-text">
          Это временная заглушка раздела до реализации бизнес-логики выгрузки
          отчётов кафедры. Актуальные показатели по студентам, научным
          руководителям и заявкам доступны на главной странице и в разделе
          «Руководители и студенты».
        </p>
        {onNavigate && (
          <div className="zk-stub-actions">
            <button
              type="button"
              className="zk-stub-btn zk-stub-btn--primary"
              onClick={() => onNavigate('dashboard')}
            >
              Перейти на главную
            </button>
            <button
              type="button"
              className="zk-stub-btn"
              onClick={() => onNavigate('supervisors')}
            >
              Руководители и студенты
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
