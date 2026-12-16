import { useEffect, useState } from 'react';
import { apiClient } from './api/client';

interface Comment {
    id: number;
    body: string;
    created_at: string;
}

export function WorkComments({ assignmentId, canWrite }: { assignmentId: number; canWrite: boolean }) {
    const endpoint = `/works/${assignmentId}/comments`;
    const [comments, setComments] = useState<Comment[]>();
    const [body, setBody] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        let active = true;
        apiClient<Comment[]>(endpoint).then(rows => { if (active) setComments(rows); })
            .catch(() => { if (active) setError('Не удалось загрузить комментарии'); });
        return () => { active = false; };
    }, [endpoint]);
    async function save() {
        setSaving(true);
        setError('');
        try {
            const row = await apiClient<Comment>(endpoint, { method: 'POST', body: JSON.stringify({body}) });
            setComments(previous => [...(previous ?? []), row]);
            setBody('');
        } catch { setError('Не удалось сохранить комментарий'); }
        finally { setSaving(false); }
    }
    return <section><h2>Комментарии научрука</h2>
        {error && <p role="alert">{error}</p>}
        {!comments && !error && <p>Загрузка…</p>}
        {comments?.length === 0 && <p>Комментариев пока нет</p>}
        {comments?.map(row => <article key={row.id}><time dateTime={row.created_at}>
            {new Date(row.created_at).toLocaleString('ru-RU')}</time><p>{row.body}</p></article>)}
        {canWrite && <form onSubmit={e => { e.preventDefault(); void save(); }}>
            <label>Комментарий к работе<textarea required value={body} onChange={e => setBody(e.target.value)} /></label>
            <button disabled={saving || !comments || !body.trim()}>Сохранить комментарий</button>
        </form>}
    </section>;
}
