import { useEffect, useState } from 'react';
import { API_BASE_URL, apiClient } from './api/client';

interface WorkFile { id: number; original_name: string; size_bytes: number; }
export function WorkFiles({ assignmentId, upload }: { assignmentId: number; upload: boolean }) {
    const endpoint = `/works/${assignmentId}/files`;
    const [files, setFiles] = useState<WorkFile[]>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let active = true;
        apiClient<WorkFile[]>(endpoint).then(rows => { if (active) setFiles(rows); })
            .catch(() => { if (active) setError('Не удалось получить список файлов'); });
        return () => { active = false; };
    }, [endpoint]);
    async function send(form: HTMLFormElement) {
        setBusy(true);
        setError('');
        try {
            const row = await apiClient<WorkFile>(endpoint, {method:'POST', body:new FormData(form)});
            setFiles(previous => [...(previous ?? []), row]);
            form.reset();
        } catch { setError('Не удалось сохранить файл'); }
        finally { setBusy(false); }
    }
    async function download(file: WorkFile) {
        setError('');
        try {
            const response = await fetch(`${API_BASE_URL}${endpoint}/${file.id}`, {
                headers: { Authorization: 'Bearer ' + localStorage.getItem('access_token') },
            });
            if (!response.ok) throw Error();
            const link = document.createElement('a');
            link.href = URL.createObjectURL(await response.blob());
            link.download = file.original_name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        } catch { setError('Не удалось скачать файл'); }
    }
    return <section><h2>Файлы работы</h2>
        {error && <p role="alert">{error}</p>}
        {!files && !error && <p>Загрузка…</p>}
        {files?.length === 0 && <p>Файлов пока нет</p>}
        {files?.map(file => <p key={file.id}><button onClick={() => void download(file)}>
            {file.original_name}</button> · {file.size_bytes} Б</p>)}
        {upload && <form onSubmit={e => {e.preventDefault(); void send(e.currentTarget);}}>
            <label>Файл работы <input name="file" type="file" required /></label>
            <button disabled={busy || !files}>Загрузить файл</button>
        </form>}
    </section>;
}
