import { Info, ChevronDown } from "lucide-react";
import type { StudentData } from "../../entities/student/student";
import { Heading } from "./StudentComponents";
import "./StudentSupportPage.css";

const questions = [
  [
    "Куда обратиться при технической ошибке?",
    "Опишите ошибку, страницу и действия перед её появлением. Если возможно, приложите скриншот и обратитесь в поддержку.",
  ],
  [
    "Что делать, если не получается войти в систему?",
    "Проверьте введённые данные. Если войти не удаётся, обратитесь в поддержку.",
  ],
  [
    "Как посмотреть информацию о своей теме ВКР?",
    "Откройте раздел «Моя работа» и нажмите на название темы.",
  ],
  [
    "Где посмотреть текущий этап выполнения ВКР?",
    "Откройте раздел «Моя работа» или перейдите к этапам ВКР.",
  ],
  [
    "Куда обращаться, если научный руководитель не отображается?",
    "Обратитесь в поддержку для уточнения информации.",
  ],
  [
    "Как получить помощь по работе с системой?",
    "Используйте контакты поддержки, когда они будут опубликованы.",
  ],
  [
    "Где посмотреть прикреплённые файлы?",
    "Откройте информацию о соответствующем этапе ВКР.",
  ],
];

export function StudentSupportPage({
  data,
}: {
  data: StudentData;
  navigate: (page: string) => void;
}) {
  return <SupportPage support={data.support} student />;
}

export function SupportPage({
  support,
  student = false,
}: {
  support?: StudentData["support"];
  student?: boolean;
}) {
  return (
    <>
      <Heading title="Поддержка" />
      <article className="st-card st-support-intro">
        <h3>Нужна помощь?</h3>
        <p>
          Выберите подходящий раздел или воспользуйтесь контактами поддержки,
          чтобы получить помощь по работе с системой.
        </p>
      </article>
      <h3 className="st-support-heading">Связаться с поддержкой</h3>
      <div className="st-card st-support-contact">
        <Info size={18} />
        <span>
          {[support?.channel, support?.contact].filter(Boolean).join(" — ") ||
            "Контактная информация уточняется"}
        </span>
      </div>
      <h3 className="st-support-heading">График работы</h3>
      <div className="st-card">
        <p>{support?.hours || "График работы уточняется"}</p>
        <details className="st-support-schedule">
          <summary>Посмотреть график работы</summary>
          <p>{support?.hours || "График пока не опубликован."}</p>
        </details>
      </div>
      <h3 className="st-support-heading">Часто задаваемые вопросы</h3>
      <div className="st-card st-faq">
        {questions
          .filter((_, index) => student || [0, 1, 5].includes(index))
          .map(([question, answer]) => (
            <details key={question}>
              <summary>
                <span>{question}</span>
                <ChevronDown size={20} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
      </div>
    </>
  );
}
