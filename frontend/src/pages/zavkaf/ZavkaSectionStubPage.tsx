import React from 'react';
import { CircleHelp, FileText } from 'lucide-react';
import './ZavkaReportsPage.css';

export interface ZavkaSectionStubPageProps {
  section: 'docs' | 'help';
  onNavigate?: (page: string) => void;
}

/**
 * Временная заглушка разделов «Документы» (/department/docs) и «Помощь» (/department/help)
 * кабинета заведующего кафедрой до реализации бизнес-логики.
 */
export const ZavkaSectionStubPage: React.FC<ZavkaSectionStubPageProps> = ({
  section,
  onNavigate,
}) => {
  const isDocs = section === 'docs';

  return (
    <div className="zk-stub-page">
      <div className="zk-stub-header">
        <h1 className="zk-stub-title">
          {isDocs ? 'Документы кафедры' : 'Помощь и справка'}
        </h1>
        <p className="zk-stub-subtitle">
          {isDocs
            ? 'Шаблоны приказов, протоколов и нормативные документы ВКР'
            : 'Справочные материалы по работе в кабинете заведующего кафедрой'}
        </p>
      </div>

      <section
        className="zk-stub-card"
        aria-label={
          isDocs
            ? 'Временная заглушка раздела Документы'
            : 'Временная заглушка раздела Помощь'
        }
      >
        <span className="zk-stub-badge">
          {isDocs ? <FileText size={14} /> : <CircleHelp size={14} />}
          <span>Временная заглушка · В разработке</span>
        </span>
        <h2 className="zk-stub-card-title">
          {isDocs
            ? 'Раздел «Документы» находится в разработке'
            : 'Раздел «Помощь» находится в разработке'}
        </h2>
        <p className="zk-stub-card-text">
          {isDocs
            ? 'Это временная заглушка раздела до реализации бизнес-логики документооборота и хранения шаблонов кафедры.'
            : 'Это временная заглушка раздела до реализации бизнес-логики встроенной справки и регламентов для заведующего кафедрой.'}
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
              onClick={() => onNavigate('applications')}
            >
              Открыть заявки
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
