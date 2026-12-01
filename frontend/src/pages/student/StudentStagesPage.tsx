import {
  ArrowLeft,
  Check,
  ChevronRight,
  History,
  FileText,
  Circle,
} from "lucide-react";
import { useState } from "react";
import type { StudentData } from "../../entities/student/student";
import { Heading, StatusBadge } from "./StudentComponents";
import { shortName } from "./studentUtils";
import "./StudentStagesPage.css";
export function StudentStagesPage({
  data,
  navigate,
}: {
  data: StudentData;
  navigate: (p: string) => void;
}) {
  const [id, setId] = useState<number | null>(null);
  const topic = data.topics.find((t) => t.id === data.workTopicId);
  return (
    <>
      <button className="st-link" onClick={() => navigate("my-work")}>
        <ArrowLeft size={16} />
        Перейти в раздел «Моя работа»
      </button>
      <Heading title="Этапы ВКР" />
      {topic && (
        <div className="st-card st-stage-summary">
          <div className="st-stage-summary-item">
            <span>ТЕМА ВКР</span>
            <button
              className="st-stage-topic-link"
              onClick={() => navigate("my-work")}
            >
              «{topic.title}»
            </button>
          </div>
          <div className="st-stage-summary-item">
            <span>Научный руководитель</span>
            <strong>{shortName(topic.supervisor)}</strong>
          </div>
          <div className="st-stage-summary-item">
            <span>Направление</span>
            <strong>{topic.direction}</strong>
          </div>
          <div className="st-stage-summary-item">
            <span>Выполнено</span>
            <strong>
              {data.stages.filter((s) => s.status === "done").length} из{" "}
              {data.stages.length}
            </strong>
          </div>
        </div>
      )}
      <div className="st-timeline">
        <div className="st-timeline-list">
          {data.stages.map((stageItem) => {
            const Marker =
              stageItem.status === "done"
                ? Check
                : stageItem.status === "waiting"
                  ? History
                  : Circle;

            const expanded = id === stageItem.id;
            return (
              <div key={stageItem.id} className="st-timeline-entry">
                <span
                  className={`st-timeline-marker st-${stageItem.status}`}
                  aria-hidden="true"
                >
                  {stageItem.status === "current" ||
                  stageItem.status === "locked" ? (
                    <span className="st-marker-dot" />
                  ) : (
                    <Marker size={16} />
                  )}
                </span>
                <article
                  className={`st-card st-timeline-card st-row-${stageItem.status}`}
                >
                  <button
                    className="st-stage-trigger"
                    aria-expanded={expanded}
                    onClick={() => setId(expanded ? null : stageItem.id)}
                  >
                    <span className="st-stage-copy">
                      <strong>{stageItem.title}</strong>
                      <span className="st-stage-date">
                        {stageItem.status === "done" ? "" : "Срок: "}
                        {stageItem.date}
                      </span>
                    </span>
                    <StatusBadge status={stageItem.status} />
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                  {expanded && (
                    <div className="st-stage-inline">
                      {stageItem.description && <p>{stageItem.description}</p>}
                      <div className="st-stage-resources">
                        <h4>КОММЕНТАРИЙ РУКОВОДИТЕЛЯ</h4>
                        <p
                          className={
                            stageItem.comment
                              ? undefined
                              : "st-stage-empty-text"
                          }
                        >
                          {stageItem.comment || "Комментарий пока не добавлен"}
                        </p>
                        <h4>ПРИКРЕПЛЁННЫЕ ФАЙЛЫ</h4>
                        {stageItem.files.length ? (
                          <ul>
                            {stageItem.files.map((file, index) => (
                              <li key={`${file}-${index}`}>{file}</li>
                            ))}
                          </ul>
                        ) : (
                          <div className="st-empty st-stage-files">
                            <FileText size={24} />
                            Файлы к этапу не прикреплены
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
