import { WorkFiles } from '../../shared/WorkFiles';
import { WorkComments } from '../../shared/WorkComments';
import { ArrowRight, Bell, Check } from 'lucide-react';
import type { StudentData } from '../../entities/student/student';
import { Heading, StatusBadge } from './StudentComponents';
import { shortName } from './studentUtils';
import './StudentWorkPage.css';
export function StudentWorkPage({ data, navigate }: {
    data: StudentData;
    navigate: (p: string) => void;
}) {
    const topic = data.workTopic ?? data.topics.find(t => t.id === data.workTopicId);
    const work = data.work;
    const progress = work?.readiness_percent ?? work?.progress_percent ?? 0;
    const done = data.stages.filter(s => s.status === 'done').length;
    const current = data.stages.find(s => s.status === 'current');
    return <>
        <Heading title="Моя работа"/>
        {work && <WorkFiles key={work.id} assignmentId={work.id} upload />}
        {work && <WorkComments key={work.id} assignmentId={work.id} canWrite={false} />}
        {!topic ? <div className="st-card st-empty">Тема ещё не закреплена
            <button className="st-outline" onClick={() => navigate('catalog')}>Каталог тем
            </button>
        </div> : <>
            <article className="st-card st-work-topic">
                <small>ТЕМА ВКР
                </small>
                <h2>«
                    {topic.title}»
                </h2>
                <div className="st-meta">
                    <span className="st-meta-item">Направление
                        <strong>
                            {topic.direction}
                        </strong>
                    </span>
                    <span className="st-meta-item">Научный руководитель
                        <strong className="st-blue">
                            {shortName(topic.supervisor)}
                        </strong>
                    </span>
                    <span className="st-meta-item">Статус
                        {work?.status === 'completed' ? <strong>Завершена</strong> : <StatusBadge status="approved"/>}
                    </span>
                </div>
            </article>
            <div className="st-two">
                <article className="st-card st-progress">
                    <h3>Прогресс ВКР
                    </h3>
                    {work ? <>
                        <p>{work.current_stage_label} · {progress}%</p>
                        <div className="st-progress-track" role="progressbar" aria-label="Прогресс ВКР"
                            aria-valuenow={progress} aria-valuemax={100}>
                            <div style={{ width: `${progress}%` }}/>
                        </div>
                        <p>Допуск к защите: {
                            work.current_stage === 'defended' ? 'защищена'
                                : work.current_stage === 'admitted_to_defense' ? 'допущена' : 'допуск ещё не получен'
                        }</p>
                        <details>
                            <summary>История изменений</summary>
                            {work.progress_history?.length ? <ul>
                                {work.progress_history.map((entry, index) => <li key={`${entry.changed_at}-${index}`}>
                                    {new Date(entry.changed_at).toLocaleString('ru-RU')} · {entry.progress_percent}%
                                    {entry.comment && <p>{entry.comment}</p>}
                                </li>)}
                            </ul> : <p>Изменений пока нет</p>}
                        </details>
                    </> : <>
                        <p>Выполнено этапов: {done} из {data.stages.length}</p>
                        <div className="st-progress-track" role="progressbar" aria-valuenow={done} aria-valuemax={data.stages.length}>
                            <div style={{ width: `${data.stages.length ? done / data.stages.length * 100 : 0}%` }}/>
                        </div>
                        <span className="st-green">
                            <Check size={16}/> {done === data.stages.length ? 'Все этапы выполнены' : 'Работа в процессе'}
                        </span>
                    </>}
                </article>
                {current && <article className="st-card">
                    <div className="st-between">
                        <h3>Текущий этап
                        </h3>
                        <small>Срок:
                            {current.date}
                        </small>
                    </div>
                    <h3>
                        {current.title}
                    </h3>
                    <p>
                        {current.description}
                    </p>
                    <button className="st-primary" onClick={() => navigate('stages')}>Перейти к этапам ВКР
                        <ArrowRight size={18}/>
                    </button>
                </article>}
            </div>
            <h3>Важная информация
            </h3>
            <div className="st-card st-empty">
                <Bell />{data.notifications.length ? data.notifications.map(notification => <p key={notification.id}>{notification.title}</p>) : "Пока нет важных уведомлений"}
            </div>
        </>}
    </>;
}
