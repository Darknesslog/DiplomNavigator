import { useEffect, useState } from 'react';
import { apiClient } from './api/client';

interface Submission {
    id: number;
    submitted_at: string;
    comment: string | null;
    received_at: string | null;
}

interface Plan {
    readiness_percent: number | null;
    stages: {
        topic_stage_id: number;
        title: string;
        description: string | null;
        due_at: string;
        is_included: boolean;
        completed_at: string | null;
        submissions: Submission[];
    }[];
}

export function AssignmentStages({ assignmentId, supervisor, active }: {
    assignmentId: number;
    supervisor: boolean;
    active: boolean;
}) {
    const path = `/works/${assignmentId}/stages`;
    const [plan, setPlan] = useState<Plan>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let current = true;
        apiClient<Plan>(path).then(value => { if (current) setPlan(value); })
            .catch(() => { if (current) setError('Не удалось загрузить этапы'); });
        return () => { current = false; };
    }, [path]);
    async function change(endpoint: string, method: string, body?: object) {
        setBusy(true);
        setError('');
        try {
            await apiClient(endpoint, { method, body: body && JSON.stringify(body) });
            setPlan(await apiClient<Plan>(path));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Не удалось сохранить изменение');
        } finally { setBusy(false); }
    }
    return <section aria-label="Индивидуальный план">
        {error && <p role="alert">{error}</p>}
        {!plan && !error && <p role="status">Загрузка этапов…</p>}
        {plan && !plan.stages.length && <p>План этапов пока пуст</p>}
        {plan?.readiness_percent != null && <p>Готовность по этапам: {plan.readiness_percent}%</p>}
        {plan?.stages.map(stage => {
            const endpoint = `${path}/${stage.topic_stage_id}`;
            const latest = stage.submissions.at(-1);
            const editable = active && stage.is_included && !stage.completed_at;
            return <article className="st-card" key={stage.topic_stage_id}>
                <h3>{stage.title}</h3>
                <p>{stage.description}</p>
                <p>Срок: {new Date(stage.due_at).toLocaleString('ru-RU')}</p>
                {stage.completed_at && <p>Этап принят</p>}
                {!stage.is_included && <p>Этап архивирован</p>}
                {stage.submissions.map(item => <p key={item.id}>
                    {new Date(item.submitted_at).toLocaleString('ru-RU')} · {item.comment}
                    {item.received_at && ' · Получение подтверждено'}
                </p>)}
                {editable && supervisor && <form onSubmit={event => {
                    event.preventDefault();
                    const date = String(new FormData(event.currentTarget).get('deadline'));
                    void change(endpoint + '/deadline', 'PATCH', { due_at: new Date(date).toISOString() });
                }}>
                    <label>Индивидуальный срок <input required type="datetime-local" name="deadline" /></label>
                    <button disabled={busy}>Изменить срок</button>
                </form>}
                {editable && !supervisor && <form onSubmit={event => {
                    event.preventDefault();
                    const comment = String(new FormData(event.currentTarget).get('location')).trim();
                    if (comment) void change(endpoint + '/submissions', 'POST', { comment });
                }}>
                    <label>Где передан материал <input name="location" required maxLength={5000} /></label>
                    <button disabled={busy}>Отправить на проверку</button>
                </form>}
                {editable && supervisor && latest && (latest.received_at
                    ? <button disabled={busy} onClick={() => void change(endpoint + '/accept', 'POST', {})}>Принять этап</button>
                    : <button disabled={busy} onClick={() => void change(`${endpoint}/submissions/${latest.id}/receipt`, 'PUT')}>Подтвердить получение</button>)}
            </article>;
        })}
    </section>;
}
