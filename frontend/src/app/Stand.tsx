import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { apiClient, API_BASE_URL } from '../shared/api/client';
import type { UserProfile } from '../shared/api/auth';
import { version as frontendVersion } from '../../package.json';
import { StandAccounts, StandImpact, StandSettings, type StandAccount } from './StandTools';
import { standMessage, standTime } from './standFormat';
import './Stand.css';

export const standEnabled = import.meta.env.VITE_STAND_ENABLED === 'true';
const session = Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('');

type Row = { id: number; label: string; state: string; due_at: string | null; stages: Row[] };
type LogEntry = { id: number; time: string; category: 'request' | 'organizer' | 'error'; message: string };
type Session = { session: string; screen: string; request: string; role: string; user_id: number; seen: string };
type Overview = {
  accounts: StandAccount[];
  sessions: Session[];
  works: Row[];
  topics: Row[];
  students: Row[];
  applications: Row[];
  changes: LogEntry[];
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
  states?: [string, string][];
};
const actions: Action[] = [
  { id: 'topic_state', label: 'Изменить статус темы', resource: 'topics', detail: 'Комментарий',
    states: [['draft', 'Черновик'], ['published', 'Опубликована'], ['changes_requested', 'На доработке'],
      ['rejected', 'Отклонена'], ['archived', 'Архив']] },
  { id: 'application_state', label: 'Изменить статус заявки', resource: 'applications', detail: 'Комментарий',
    states: [['pending', 'На рассмотрении'], ['approved', 'Одобрена'], ['rejected', 'Отклонена'],
      ['withdrawn', 'Отозвана'], ['expired', 'Истекла']] },
  { id: 'assignment_state', label: 'Изменить статус закрепления', resource: 'works',
    states: [['active', 'Активно'], ['completed', 'Завершено'], ['cancelled', 'Отменено']] },
  { id: 'work_progress', label: 'Изменить статус и прогресс ВКР', resource: 'works',
    states: [['in_progress', 'В работе'], ['under_review', 'На проверке'],
      ['admitted_to_defense', 'Допуск к защите'], ['defended', 'Защищена']] },
  { id: 'deadline', label: 'Перенести срок или создать просрочку', resource: 'works', stage: true, date: true },
  { id: 'submit_stage', label: 'Отправить этап', resource: 'works', stage: true, detail: 'Где передан материал' },
  { id: 'receive', label: 'Подтвердить получение', resource: 'works', stage: true },
  { id: 'accept', label: 'Принять этап', resource: 'works', stage: true },
  { id: 'reopen_stage', label: 'Вернуть принятый этап на проверку', resource: 'works', stage: true, confirm: true },
  { id: 'reset_receipt', label: 'Снять отметку о получении', resource: 'works', stage: true },
  { id: 'archive_stage', label: 'Архивировать этап в плане темы', resource: 'works', stage: true, confirm: true },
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
const roles: Record<string, string> = { student: 'Студент', nauchruk: 'Научрук', zavkaf: 'Завкафедрой', admin: 'Администратор' };

async function operatorApi<T>(base: string, key: string, endpoint: string, body?: object): Promise<T> {
  const res = await fetch(base + '/stand/' + endpoint, {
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
    if (!profile || !profile.email.endsWith('@example.com') || pathname === '/stand') return;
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

type Selection = { resource: Resource; row: Row; stage?: Row };
type Menu = Selection & { x: number; y: number };
type Tab = 'log' | 'sessions' | Resource;
type View = 'commands' | 'accounts' | 'settings' | 'log';
const tabs: Record<Tab, string> = {
  log: 'Журнал', sessions: 'Сессии', students: 'Студенты',
  topics: 'Темы', works: 'Работы и этапы', applications: 'Заявки',
};
const logLabels: Record<LogEntry['category'], string> = {
  request: 'Запрос', organizer: 'Организатор', error: 'Ошибка',
};

const connectedStands = [
  { label: 'Стенд A · заявки', url: import.meta.env.VITE_STAND_API_A },
  { label: 'Стенд B · этапы', url: import.meta.env.VITE_STAND_API_B },
].filter((stand): stand is { label: string; url: string } => Boolean(stand.url));

export function StandPanel({ localSession, onClose }: { localSession?: string; onClose?: () => void }) {
  const [base, setBase] = useState(API_BASE_URL);
  const selector = !localSession && connectedStands.length > 1 ? <label>Подключение
    <select value={base} onChange={event => setBase(event.target.value)}>
      {!connectedStands.some(stand => stand.url === base) && <option value={base}>Текущий стенд</option>}
      {connectedStands.map(stand => <option key={stand.url} value={stand.url}>{stand.label}</option>)}
    </select>
  </label> : null;
  return <ConnectedStandPanel key={base} base={base} selector={selector}
    localSession={localSession} onClose={onClose} />;
}

function ConnectedStandPanel({ base, selector, localSession, onClose }: {
  base: string; selector: React.ReactNode; localSession?: string; onClose?: () => void;
}) {
  const request = useCallback(<T,>(key: string, endpoint: string, body?: object) =>
    operatorApi<T>(base, key, endpoint, body), [base]);
  const [key, setKey] = useState('');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>('log');
  const [view, setView] = useState<View>('log');
  const [layout, setLayout] = useState(() =>
    new URLSearchParams(window.location.search).get('layout') === 'classic' ? 'classic' : 'toolbar',
  );
  const [editorTarget, setEditorTarget] = useState('');
  const [scenario, setScenario] = useState<{ student_email: string; assignment_id: number; title: string } | null>(null);
  const [logFilter, setLogFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [pausedLog, setPausedLog] = useState<LogEntry[] | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [editor, setEditor] = useState<(Selection & { action: Action }) | null>(null);
  const [target, setTarget] = useState(localSession ?? '');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const connected = overview !== null;
  const editorForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (editor) editorForm.current?.scrollIntoView({ block: 'nearest' });
  }, [editor]);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      setOverview(await request(key, 'overview'));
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
      void request<Overview>(key, 'overview').then(value => {
        if (active) setOverview(value);
      }).catch(problem => {
        if (active) setError((problem as Error).message);
      });
    }, 2500);
    return () => { active = false; clearInterval(interval); };
  }, [connected, key, request]);

  useEffect(() => {
    if (!menu) return;
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        setMenu(null);
      }
    }
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [menu]);

  function selectTab(value: Tab) {
    setTab(value);
    setView(value === 'log' ? 'log' : 'commands');
    setMenu(null);
    setEditor(null);
    setError('');
    setResult('');
  }

  function selectView(value: View) {
    if (value === 'commands') {
      selectTab('students');
    } else {
      selectTab('log');
      setView(value);
      if (value === 'log') {
        setLogFilter('all');
        setSearch('');
        setPausedLog(null);
      }
    }
  }

  function showMenu(selection: Selection, x: number, y: number) {
    setMenu({
      ...selection,
      x: Math.max(8, Math.min(x, window.innerWidth - 296)),
      y: Math.max(8, Math.min(y, window.innerHeight - 280)),
    });
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const { action, row, stage } = editor;
    if (action.confirm && !window.confirm(action.label + '?')) return;
    const fields = new FormData(event.currentTarget);
    const date = String(fields.get('due') ?? '');
    setError('');
    setResult('');
    setBusy(true);
    try {
      const response = await request<{ message: string }>(key, 'command', {
        action: action.id, primary: row.id,
        secondary: stage?.id || Number(fields.get('secondary')) || null,
        text: String(fields.get('detail') ?? ''),
        state: String(fields.get('state') ?? ''),
        percent: Number(fields.get('percent') ?? 0),
        due_at: date ? new Date(date).toISOString() : null, session: target || null,
      });
      setResult(response.message);
      setEditor(null);
      setOverview(await request(key, 'overview'));
    } catch (problem) {
      setError((problem as Error).message);
      setOverview(await request<Overview>(key, 'overview').catch(() => overview));
    } finally {
      setBusy(false);
    }
  }

  async function startScenario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const templateId = Number(new FormData(event.currentTarget).get('template'));
    setBusy(true);
    setError('');
    try {
      setScenario(await request(key, 'scenarios/stage-review', { template_id: templateId }));
      setOverview(await request(key, 'overview'));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function record(selection: Selection) {
    const item = selection.stage ?? selection.row;
    return <li key={item.id} className={selection.stage ? 'stand-record stand-stage' : 'stand-record'}
      onContextMenu={event => {
        event.preventDefault();
        event.stopPropagation();
        showMenu(selection, event.clientX, event.clientY);
      }}>
      <button className="stand-record-action" type="button" aria-haspopup="menu" onClick={event => {
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        showMenu(selection, bounds.left, bounds.bottom);
      }}>
        <span>#{item.id} {item.label}</span>
        <span><code>{item.state}</code>{item.due_at && ' · ' + standTime(item.due_at)}</span>
        <span aria-hidden="true">⋯</span>
      </button>
      {!selection.stage && item.stages.length > 0 && <ul>
        {item.stages.map(stage => record({ ...selection, stage }))}
      </ul>}
    </li>;
  }

  const logs = (pausedLog ?? overview?.changes ?? []).filter(entry =>
    (logFilter === 'all' || entry.category === logFilter) &&
    entry.message.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return <main className={`stand-panel stand-layout-${layout}`} onClick={() => menu && setMenu(null)}>
    <header>
      <h1>Панель стенда</h1>
      {selector}
      <label>Вариант <select value={layout} onChange={event => {
        setLayout(event.target.value);
        selectTab('log');
      }}>
        <option value="toolbar">С верхней строкой</option>
        <option value="classic">Классический</option>
      </select></label>
      {onClose && <button type="button" onClick={onClose}>Закрыть</button>}
    </header>
    {error && <p role="alert">{error}</p>}
    {result && <p role="status">{standMessage(result)}</p>}
    {!overview ? <form onSubmit={connect} className="stand-login">
      <label>Ключ организатора <input type="password" autoComplete="off" required
        value={key} onChange={event => setKey(event.target.value)} /></label>
      <button disabled={busy}>Подключиться</button>
    </form> : <>
      {layout === 'toolbar' && <nav className="stand-topnav" aria-label="Общие разделы">
        <button aria-pressed={view === 'commands'} onClick={() => selectView('commands')}>Команды</button>
        <button aria-pressed={view === 'accounts'} onClick={() => selectView('accounts')}>Пользователи (все)</button>
        <button aria-pressed={view === 'settings'} onClick={() => selectView('settings')}>Настройки</button>
        <button aria-pressed={view === 'log'} onClick={() => selectView('log')}>Журнал (все логи)</button>
      </nav>}
      <div className="stand-grid">
      <nav aria-label="Разделы панели">
        {(Object.keys(tabs) as Tab[]).map(value => <button key={value} type="button"
          aria-pressed={tab === value} onClick={() => selectTab(value)}>{tabs[value]}</button>)}
      </nav>
      <section className="stand-content" aria-label={tabs[tab]}>
        {view === 'accounts' ? <StandAccounts accounts={overview.accounts} />
          : view === 'settings' ? <StandSettings accessKey={key} request={request}
            accounts={overview.accounts} sessions={overview.sessions} />
          : tab === 'log' ? <>
          <div className="stand-toolbar">
            <label>Тип события <select value={logFilter} onChange={event => setLogFilter(event.target.value)}>
              <option value="all">Все события</option>
              {Object.entries(logLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <label>Поиск <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
            <button type="button" aria-pressed={pausedLog !== null}
              onClick={() => setPausedLog(pausedLog ? null : overview.changes)}>
              {pausedLog ? 'Возобновить' : 'Пауза'}
            </button>
          </div>
          {logs.length ? <ol className="stand-log">{logs.map(event =>
            <li key={event.id} data-category={event.category}>
              <time dateTime={event.time}>{standTime(event.time)}</time>
              <span>{logLabels[event.category]}</span>
              <span>{standMessage(event.message)}</span>
            </li>,
          )}</ol> : <p>Событий пока нет.</p>}
        </> : tab === 'sessions' ? <>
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
        </> : <>
          <h2>{tabs[tab]}</h2>
          {tab === 'works' && overview.works.length > 0 && <form className="stand-editor" onSubmit={startScenario}>
            <h3>Запустить сценарий для участника</h3>
            <label>Шаблон кафедры и руководителя <select name="template" required>
              {overview.works.map(work => <option key={work.id} value={work.id}>#{work.id} · {work.label}</option>)}
            </select></label>
            <button disabled={busy}>Подготовить приёмку этапа</button>
            {scenario && <div role="status">
              <p>Участник <code>{scenario.student_email}</code>. Используйте общий тестовый пароль.</p>
              <p>Работа #{scenario.assignment_id} · {scenario.title}</p>
              <p>Студент отправляет материал в «Этапы ВКР». Затем в этой панели откройте этап по ПКМ, подтвердите получение и примите этап.</p>
            </div>}
          </form>}
          <p>ПКМ или нажатие по записи открывает действия.</p>
          <ul className="stand-records">{overview[tab].map(row => record({ resource: tab, row }))}</ul>
          {overview[tab].length === 0 && <p>Записей пока нет.</p>}
        </>}
        {editor && <form ref={editorForm} className="stand-editor" onSubmit={apply} key={editor.action.id + ':' + editor.row.id + ':' + editor.stage?.id}>
          <h2>{editor.action.label}</h2>
          <p>#{editor.row.id} {editor.stage ? editor.stage.label : editor.row.label}</p>
          <StandImpact action={editor.action.id} current={(editor.stage ?? editor.row).state} target={editorTarget} />
          {editor.action.states && <label>Новое состояние <select name="state" required value={editorTarget}
            onChange={event => setEditorTarget(event.target.value)}>
            <option value="" disabled>Выберите состояние</option>
            {editor.action.states.map(([value]) => <option key={value} value={value}>{value}</option>)}
          </select></label>}
          {editor.action.id === 'work_progress' && <label>Ручной прогресс, % <input name="percent" type="number" min="0" max="100" defaultValue="0" required /></label>}
          {editor.action.student && <label>Студент <select name="secondary" required defaultValue="">
            <option value="" disabled>Выберите студента</option>
            {overview.students.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
          </select></label>}
          {editor.action.detail && <label>{editor.action.detail} <input name="detail" maxLength={100} /></label>}
          {editor.action.date && <label>Новый срок, пустое поле создаёт просрочку <input name="due" type="datetime-local" /></label>}
          <div className="stand-toolbar">
            <button disabled={busy}>Применить</button>
            <button type="button" disabled={busy} onClick={() => setEditor(null)}>Закрыть редактор</button>
          </div>
        </form>}
      </section>
      {menu && <div className="stand-context" role="menu" aria-label="Действия с записью"
        style={{ left: menu.x, top: menu.y }} onClick={event => event.stopPropagation()}>
        {actions.filter(action => action.resource === menu.resource && Boolean(action.stage) === Boolean(menu.stage))
          .map(action => <button key={action.id} type="button" role="menuitem" onClick={() => {
            setEditor({ ...menu, action });
            setEditorTarget('');
            setMenu(null);
            setResult('');
            setError('');
          }}>{action.label}</button>)}
      </div>}
    </div></>}
    <footer className="stand-footer">DN Admin Mode :: GUI - Darknesslog | DNAM v0.1 | {frontendVersion}</footer>
  </main>;
}
