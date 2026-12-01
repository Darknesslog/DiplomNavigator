import { useState } from "react";
import { ArrowRight, Bell, FileX, CircleCheck, Info } from "lucide-react";
import type { StudentData } from "../../entities/student/student";
import { Drawer, Heading, StatusBadge } from "./StudentComponents";
import { shortName } from "./studentUtils";
import "./StudentWorkPage.css";

export function StudentWorkPage({
  data,
  navigate,
}: {
  data: StudentData;
  navigate: (page: string) => void;
}) {
  const [topicOpen, setTopicOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const topic = data.topics.find((item) => item.id === data.workTopicId);
  const application =
    data.applications.find(
      (item) => item.topicId === data.workTopicId && item.status === "approved",
    ) ?? data.applications.find((item) => item.topicId === data.workTopicId);
  const done = data.stages.filter((stage) => stage.status === "done").length;
  const current = data.stages.find((stage) => stage.status === "current");
  const complete = data.stages.length > 0 && done === data.stages.length;

  return (
    <>
      <Heading
        title="Моя работа"
        description="Информация о вашей выпускной квалификационной работе"
      />
      {!topic ? (
        <div className="st-card st-empty">
          Тема ещё не закреплена
          <button className="st-outline" onClick={() => navigate("catalog")}>
            Каталог тем
          </button>
        </div>
      ) : (
        <>
          <article className="st-card st-work-topic">
            <small>ТЕМА ВКР</small>
            <h2>
              <button
                className="st-topic-link"
                onClick={() => setTopicOpen(true)}
                aria-haspopup="dialog"
              >
                «{topic.title}»
              </button>
            </h2>
            <div className="st-meta">
              <span className="st-meta-item">
                Научный руководитель
                <strong className="st-blue">
                  {shortName(topic.supervisor)}
                </strong>
              </span>
              <span className="st-meta-item">
                Статус закрепления
                {application ? (
                  <StatusBadge status={application.status} />
                ) : (
                  <strong>Нет данных</strong>
                )}
              </span>
              <span className="st-meta-item">
                Направление<strong>{topic.direction}</strong>
              </span>
            </div>
          </article>
          <h3 className="st-work-section">Прогресс ВКР</h3>
          <div className="st-two st-work-grid">
            <article className="st-card">
              <h3>Ваши задачи на текущем этапе</h3>
              <small>ТЕКУЩИЙ ЭТАП</small>
              <p>
                {current?.title ??
                  (complete ? "Все этапы выполнены" : "Этап не назначен")}
              </p>
              <small>ЧТО НЕОБХОДИМО СДЕЛАТЬ</small>
              <p className="st-work-muted">
                {current?.description || "Задачи пока не указаны"}
              </p>
            </article>
            <article className="st-card st-progress">
              <div className="st-between">
                <h3>Текущий этап</h3>
                {current && <small>Срок: {current.date}</small>}
              </div>
              <h3>
                {current?.title ??
                  (complete ? "Все этапы выполнены" : "Этап не назначен")}
              </h3>
              <p>{current?.description}</p>
              <div className="st-progress-bottom">
                <p>
                  Выполнено этапов: {done} из {data.stages.length}
                </p>
                {data.stages.length > 0 && (
                  <div
                    className="st-segments"
                    role="progressbar"
                    aria-label="Прогресс ВКР"
                    aria-valuemin={0}
                    aria-valuenow={done}
                    aria-valuemax={data.stages.length}
                  >
                    {data.stages.map((stage) => (
                      <span
                        key={stage.id}
                        className={`st-segment st-segment-${stage.status}`}
                      />
                    ))}
                  </div>
                )}
                <button
                  className="st-primary"
                  onClick={() => navigate("stages")}
                >
                  Перейти к этапам ВКР <ArrowRight size={18} />
                </button>
              </div>
            </article>
          </div>
          <h3 className="st-work-section">Статус выполнения</h3>
          <article className="st-card st-work-summary">
            <div className="st-between st-summary-header">
              <strong
                className={
                  complete || current
                    ? "st-summary-status st-green"
                    : "st-summary-status"
                }
              >
                {complete || current ? (
                  <CircleCheck size={16} className="st-summary-check" />
                ) : (
                  <Info size={16} />
                )}
                {complete
                  ? "Все этапы выполнены"
                  : current
                    ? "Работа в процессе"
                    : "Нет текущего этапа"}
              </strong>
              <button
                className="st-outline st-summary-toggle"
                aria-expanded={summaryOpen}
                aria-controls="work-summary"
                onClick={() => setSummaryOpen((value) => !value)}
              >
                {summaryOpen ? "Свернуть" : "Развернуть"}
              </button>
            </div>
            {summaryOpen && (
              <div id="work-summary" className="st-meta">
                <span className="st-meta-item">
                  ТЕКУЩИЙ ЭТАП<strong>{current?.title ?? "Не указан"}</strong>
                </span>
                <span className="st-meta-item">
                  НАУЧНЫЙ РУКОВОДИТЕЛЬ
                  <strong>{shortName(topic.supervisor)}</strong>
                </span>
                <span className="st-meta-item">
                  КОММЕНТАРИЙ РУКОВОДИТЕЛЯ
                  <strong
                    className={
                      current?.comment ? undefined : "st-comment-empty"
                    }
                  >
                    {current?.comment || "Комментариев пока нет"}
                  </strong>
                </span>
              </div>
            )}
          </article>
          {data.notifications.length > 0 && (
            <>
              <h3 className="st-work-section">Важная информация</h3>
              <div className="st-card">
                <Bell size={18} />
                {data.notifications.map((item) => (
                  <p key={item.id}>{item.title}</p>
                ))}
              </div>
            </>
          )}
          {topicOpen && (
            <Drawer
              title="Информация о теме"
              onClose={() => setTopicOpen(false)}
            >
              <div className="st-topic-details">
                <small>НАЗВАНИЕ ТЕМЫ</small>
                <h3>«{topic.title}»</h3>
                <small>ОПИСАНИЕ</small>
                <p>{topic.description || "Описание темы пока не указано"}</p>
                <small>ОГРАНИЧЕНИЯ И ТРЕБОВАНИЯ</small>
                <p>—</p>
                <small>НАУЧНЫЙ РУКОВОДИТЕЛЬ</small>
                <p className="st-blue">{shortName(topic.supervisor)}</p>
                <small>СТАТУС ЗАКРЕПЛЕНИЯ</small>
                <p>
                  {application ? (
                    <StatusBadge status={application.status} />
                  ) : (
                    "Нет данных"
                  )}
                </p>
                <small>КОММЕНТАРИЙ К ТЕКУЩЕМУ ЭТАПУ</small>
                <p>{current?.comment || "Комментариев пока нет"}</p>
                <small>ФАЙЛЫ ТЕКУЩЕГО ЭТАПА</small>
                {current?.files.length ? (
                  <ul>
                    {current.files.map((file, index) => (
                      <li key={`${file}-${index}`}>{file}</li>
                    ))}
                  </ul>
                ) : (
                  <div className="st-empty st-file-empty">
                    <FileX size={24} />
                    Файлы этапа пока не прикреплены
                  </div>
                )}
              </div>
            </Drawer>
          )}
        </>
      )}
    </>
  );
}
