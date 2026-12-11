import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { apiClient, API_BASE_URL } from '../shared/api/client';
import type { UserProfile } from '../shared/api/auth';
import './Stand.css';

export const standEnabled = import.meta.env.VITE_STAND_ENABLED === 'true';
const session = Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('');

type Row = { id: number; label: string };
type Session = { session: string; screen: string; request: string; role: string; user_id: number };
type Overview = {
  sessions: Session[];
  works: Row[];
  topics: Row[];
  students: Row[];
  applications: Row[];
  changes: string[];
};
type Resource = 'works' | 'topics' | 'students' | 'applications';
type Action = {
  id: string;
  label: string;
  resource: Resource;
  stage?: boolean;
  student?: boolean;
  detail?: string;
  date?: boolean;
  confirm?: boolean;
};
const actions: Action[] = [
  { id: 'deadline', label: 'Перенести срок или создать просрочку', resource: 'works', stage: true, date: true },
  { id: 'submit_stage', label: 'Отправить этап', resource: 'works', stage: true, detail: 'Где передан материал' },
  { id: 'receive', label: 'Подтвердить получение', resource: 'works', stage: true },
  { id: 'accept', label: 'Принять этап', resource: 'works', stage: true },
  { id: 'demo_file', label: 'Загрузить демонстрационный файл', resource: 'works' },
  { id: 'topic', label: 'Создать тему от кафедры', resource: 'topics', detail: 'Название новой темы' },
  { id: 'publish_topic', label: 'Опубликовать тему', resource: 'topics' },
  { id: 'archive_topic', label: 'Архивировать тему панели', resource: 'topics', confirm: true },
  { id: 'student', label: 'Добавить тестового студента', resource: 'students', detail: 'Фамилия' },
  { id: 'deactivate', label: 'Отключить тестового студента', resource: 'students', confirm: true },
  { id: 'activate', label: 'Включить тестового студента', resource: 'students' },
  { id: 'apply', label: 'Подать заявку студента', resource: 'topics', student: true },
  { id: 'approve', label: 'Одобрить заявку', resource: 'applications' },
  { id: 'reject', label: 'Отклонить заявку', resource: 'applications', detail: 'Причина отказа', confirm: true },
  { id: 'assign', label: 'Закрепить студента вручную', resource: 'topics', student: true },
  { id: 'cancel', label: 'Отменить закрепление', resource: 'works', confirm: true },
];
const labels = { works: 'Работа', topics: 'Тема', students: 'Студент', applications: 'Заявка' };
const roles: Record<string, string> = { student: 'Студент', nauchruk: 'Научрук', zavkaf: 'Завкафедрой', admin: 'Администратор' };

async function operatorApi<T>(key: string, endpoint: string, body?: object): Promise<T> {
  const res = await fetch(API_BASE_URL + '/stand/' + endpoint, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Stand-Key': key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) {
    throw new Error(typeof result.detail === 'string' ? result.detail : `Запрос отклонён (${res.status})`);
  }
  return result as T;
}

export function StandMonitor({ profile }: { profile: UserProfile | null }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.code === 'KeyM') {
        event.preventDefault();
        setOpen(value => !value);
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (!profile || !/^(seed|stand)\..+@example\.com$/.test(profile.email) || pathname === '/stand') return;
    let last = '';
    let timer: ReturnType<typeof setTimeout>;
    const report = () => {
      void apiClient('/stand/presence', {
        method: 'POST',
        body: JSON.stringify({ session, screen: pathname, request: last }),
      }).catch(() => undefined);
    };
    const capture = (event: Event) => {
      last = (event as CustomEvent<string>).detail;
      clearTimeout(timer);
      timer = setTimeout(report, 350);
    };
    report();
    const heartbeat = setInterval(report, 15_000);
    window.addEventListener('stand-response', capture);
    return () => {
      clearTimeout(timer);
      clearInterval(heartbeat);
      window.removeEventListener('stand-response', capture);
    };
  }, [profile, pathname]);

  return open && pathname !== '/stand' ? (
    <div className="stand-overlay" role="dialog" aria-modal="true" aria-label="Панель стенда">
      <StandPanel localSession={session} onClose={() => setOpen(false)} />
    </div>
  ) : null;
}

export function StandPanel({ localSession, onClose }: { localSession?: string; onClose?: () => void }) {
  const [key, setKey] = useState('');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [action, setAction] = useState(actions[0]);
  const [target, setTarget] = useState(localSession ?? '');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const connected = overview !== null;

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      setOverview(await operatorApi(key, 'overview'));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!connected) return;
    let active = true;
    const interval = setInterval(() => {
      void operatorApi<Overview>(key, 'overview').then(value => {
        if (active) setOverview(value);
      }).catch(problem => {
        if (active) setError((problem as Error).message);
      });
    }, 5000);
    return () => { active = false; clearInterval(interval); };
  }, [connected, key]);

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.confirm && !window.confirm(action.label + '?')) return;
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get('due') ?? '');
    setError('');
    setResult('');
    setBusy(true);
    try {
      const response = await operatorApi<{ message: string }>(key, 'command', {
        action: action.id, primary: Number(fields.get('primary')),
        secondary: Number(fields.get('secondary')) || null, text: String(fields.get('detail') ?? ''),
        due_at: date ? new Date(date).toISOString() : null, session: target || null,
      });
      setResult(response.message);
      setOverview(await operatorApi(key, 'overview'));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="stand-panel">
    <header><h1>Панель стенда</h1>{onClose && <button onClick={onClose}>Закрыть</button>}</header>
    {error && <p role="alert">{error}</p>}
    {result && <p role="status">{result}</p>}
    {!overview ? <form onSubmit={connect}>
      <label>Ключ организатора <input type="password" autoComplete="off" required
        value={key} onChange={event => setKey(event.target.value)} /></label>
      <button disabled={busy}>Подключиться</button>
    </form> : <>
      <h2>Сессии</h2>
      <label>Сессия для отметки в журнале
        <select value={target} onChange={event => setTarget(event.target.value)}>
          <option value="">Общий стенд</option>
          {localSession && !overview.sessions.some(item => item.session === localSession) &&
            <option value={localSession}>Текущий ноутбук</option>}
          {overview.sessions.map(item => <option key={item.session} value={item.session}>
            {roles[item.role] ?? item.role} #{item.user_id} · {item.screen}
          </option>)}
        </select>
      </label>
      <ul>{overview.sessions.map(item => <li key={item.session}>
        {roles[item.role] ?? item.role} #{item.user_id} · {item.screen} · {item.request || 'Ожидание запроса'}
      </li>)}</ul>
      {overview.sessions.length === 0 && <p>Активных сессий пока нет.</p>}
      <h2>Тестовые ситуации</h2>
      <label>Действие <select value={action.id} onChange={event => {
        setAction(actions.find(item => item.id === event.target.value) ?? actions[0]);
      }}>{actions.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
      <form onSubmit={apply} key={action.id}>
        <label>{labels[action.resource]} <select name="primary" required defaultValue="">
          <option value="" disabled>Выберите запись</option>
          {overview[action.resource].map(row => <option key={row.id} value={row.id}>{row.id} · {row.label}</option>)}
        </select></label>
        {action.stage && <label>Номер этапа из списка <input name="secondary" type="number" min="1" required /></label>}
        {action.student && <label>Студент <select name="secondary" required defaultValue="">
          <option value="" disabled>Выберите студента</option>
          {overview.students.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
        </select></label>}
        {action.detail && <label>{action.detail} <input name="detail" maxLength={100} /></label>}
        {action.date && <label>Новый срок, пустое поле создаёт просрочку <input name="due" type="datetime-local" /></label>}
        <button disabled={busy}>Применить</button>
      </form>
      <h2>Журнал изменений</h2>
      {overview.changes.length ? <ul>{overview.changes.map((change, index) =>
        <li key={index}>{change}</li>)}</ul> : <p>Изменений пока нет.</p>}
    </>}
  </main>;
}
