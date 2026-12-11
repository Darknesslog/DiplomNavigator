import { useEffect, useState, type FormEvent } from 'react';

export type StandAccount = { id: number; email: string; role: string; is_active: boolean };
type Connection = { session: string; role: string; user_id: number; screen: string; request: string; seen: string };
type OperatorApi = <T>(key: string, endpoint: string, body?: object) => Promise<T>;
type QueryResult = { sql: string; rows: Record<string, string | number | boolean | null>[] };
type SelectResult = { columns: string[]; rows: (string | number | boolean | null)[][]; truncated: boolean };

const clock = new Intl.DateTimeFormat('ru-RU', {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow', timeZoneName: 'short',
});
export function standTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : clock.format(date);
}

export function standMessage(value: string) {
  return value.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, standTime);
}

export function StandAccounts({ accounts }: { accounts: StandAccount[] }) {
  return <>
    <h2>Пользователи стенда</h2>
    <table className="stand-table">
      <thead><tr><th>ID</th><th>Аккаунт</th><th>Роль</th><th>Статус</th></tr></thead>
      <tbody>{accounts.map(account => <tr key={account.id}>
        <td>{account.id}</td><td>{account.email}</td><td><code>{account.role}</code></td>
        <td><code>{account.is_active ? 'active' : 'inactive'}</code></td>
      </tr>)}</tbody>
    </table>
  </>;
}

const queryLabels: Record<string, string> = {
  accounts: 'Пользователи', topics: 'Темы', assignments: 'Закрепления и прогресс',
};

export function StandSettings({ accessKey, request, accounts, sessions }: {
  accessKey: string; request: OperatorApi; accounts: StandAccount[]; sessions: Connection[];
}) {
  const [catalog, setCatalog] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('accounts');
  const [customSql, setCustomSql] = useState('SELECT id, status FROM assignments ORDER BY id');
  const [customResult, setCustomResult] = useState<SelectResult | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    request<Record<string, string>>(accessKey, 'diagnostics').then(value => {
      if (active) setCatalog(value);
    }).catch(problem => {
      if (active) setError((problem as Error).message);
    });
    return () => { active = false; };
  }, [accessKey, request]);

  async function runQuery() {
    setError('');
    setBusy(true);
    setResult(null);
    try {
      setResult(await request(accessKey, 'diagnostics/' + query, {}));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setCustomResult(null);
    setBusy(true);
    try {
      setCustomResult(await request<SelectResult>(accessKey, 'select', { sql: customSql }));
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendNotice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const response = await request<{ message: string }>(accessKey, 'notifications', {
        user_id: Number(fields.get('recipient')), title: fields.get('title'), body: fields.get('body'),
      });
      setNotice(response.message);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="stand-settings">
    {error && <p role="alert">{error}</p>}
    <section>
      <h2>SQL-диагностика</h2>
      <label>Запрос для чтения <select value={query} onChange={event => {
        setQuery(event.target.value);
        setResult(null);
      }}>{Object.keys(catalog).map(id => <option key={id} value={id}>{queryLabels[id] ?? id}</option>)}</select></label>
      {catalog[query] && <pre>{catalog[query]}</pre>}
      <button disabled={busy || !catalog[query]} onClick={runQuery}>Выполнить SQL</button>
      {result && <><p>Строк получено: {result.rows.length}</p><pre>{JSON.stringify(result.rows, null, 2)}</pre></>}
    </section>
    <form onSubmit={runCustom}>
      <h2>Свой SELECT</h2>
      <p>Представления <code>users</code>, <code>topics</code>, <code>applications</code>,
        {' '}<code>assignments</code>, <code>assignment_stage_progress</code> и <code>notifications</code>.
        До 100 строк за запрос.</p>
      <label>SQL-запрос <textarea className="stand-sql" rows={5} maxLength={5000} required
        value={customSql} onChange={event => setCustomSql(event.target.value)} /></label>
      <button disabled={busy}>Выполнить SELECT</button>
      {customResult && <>
        <p>Строк получено: {customResult.rows.length}{customResult.truncated ? ' (первые 100)' : ''}</p>
        <div className="stand-sql-results">
          <table className="stand-table">
            <thead><tr>{customResult.columns.map((column, index) => <th key={index}>{column}</th>)}</tr></thead>
            <tbody>{customResult.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) =>
              <td key={cellIndex}>{cell === null ? 'NULL' : String(cell)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </>}
    </form>
    <form onSubmit={sendNotice}>
      <h2>Принудительное уведомление</h2>
      <label>Получатель <select name="recipient" required defaultValue="">
        <option value="" disabled>Выберите активного пользователя</option>
        {accounts.filter(account => account.is_active).map(account =>
          <option key={account.id} value={account.id}>{account.email} · {account.role}</option>)}
      </select></label>
      <label>Заголовок <input name="title" maxLength={120} required /></label>
      <label>Текст <textarea name="body" maxLength={1000} /></label>
      <button disabled={busy}>Отправить уведомление</button>
      {notice && <p role="status">{notice}</p>}
    </form>
    <section>
      <h2>Подключения и ответы</h2>
      <table className="stand-table">
        <thead><tr><th>Роль</th><th>Экран</th><th>Последний ответ</th><th>Активность</th></tr></thead>
        <tbody>{sessions.map(item => <tr key={item.session}>
          <td>{item.role} #{item.user_id}</td><td>{item.screen}</td>
          <td>{item.request || 'Ожидание запроса'}</td><td>{standTime(item.seen)}</td>
        </tr>)}</tbody>
      </table>
      {!sessions.length && <p>Активных сессий пока нет.</p>}
    </section>
  </div>;
}

const effects: Record<string, { sql: string; expected: string }> = {
  deadline: { sql: 'assignment_stage_progress.due_at, individual_due_at', expected: 'Состояние этапа сохраняется. Меняется индивидуальный срок.' },
  submit_stage: { sql: 'INSERT INTO assignment_stage_submissions', expected: '→ submitted' },
  receive: { sql: 'assignment_stage_submissions.received_at, received_by_user_id', expected: 'submitted → received' },
  accept: { sql: 'assignment_stage_progress.completed_at, completed_by_user_id', expected: 'received → accepted. Закрепление остаётся active.' },
  reopen_stage: { sql: 'assignment_stage_progress.completed_at = NULL, completed_by_user_id = NULL', expected: 'accepted → received' },
  reset_receipt: { sql: 'assignment_stage_submissions.received_at = NULL, received_by_user_id = NULL', expected: 'received → submitted' },
  archive_stage: { sql: 'topic_stages.archived_at, assignment_stage_progress.is_included', expected: 'Этап архивируется в плане темы. Уже принятые этапы сохраняются в прогрессе.' },
  topic_state: { sql: 'topics.status, published_at, archived_at', expected: '→ выбранный topics.status' },
  application_state: { sql: 'applications.status, decided_at, expires_at; application_status_history', expected: '→ выбранный applications.status. approved создаёт закрепление.' },
  assignment_state: { sql: 'assignments.status, cancel_reason', expected: '→ выбранный assignments.status' },
  work_progress: { sql: 'assignments.current_stage, progress_percent; assignment_progress_history', expected: '→ выбранный assignments.current_stage' },
  activate: { sql: 'users.is_active = TRUE', expected: 'inactive → active' },
  deactivate: { sql: 'users.is_active = FALSE', expected: 'active → inactive' },
  approve: { sql: 'applications.status; INSERT INTO assignments', expected: 'pending → approved. Закрепление получает active.' },
  reject: { sql: 'applications.status, decision_comment', expected: 'pending → rejected' },
  cancel: { sql: 'assignments.status, cancel_reason', expected: 'active → cancelled' },
  assign: { sql: 'INSERT INTO assignments', expected: 'Новое закрепление получает active.' },
  demo_file: { sql: 'INSERT INTO attachments, attachment_chunks', expected: 'Добавляется демонстрационный файл.' },
  student: { sql: 'INSERT INTO users, students', expected: 'Создаётся аккаунт student со статусом active.' },
  apply: { sql: 'INSERT INTO applications', expected: 'Новая заявка получает pending.' },
  topic: { sql: 'INSERT INTO topics, topic_stages', expected: 'Новая тема получает published.' },
  publish_topic: { sql: 'topics.status = published', expected: 'Тема появляется в каталоге.' },
  archive_topic: { sql: 'topics.status = archived', expected: 'Тема перемещается в архив.' },
};

export function StandImpact({ action, current, target }: { action: string; current: string; target: string }) {
  const effect = effects[action];
  if (!effect) return null;
  return <aside className="stand-impact" aria-label="Последствия операции">
    <div>Текущее состояние <code>{current}</code></div>
    <div>SQL <code>{effect.sql}</code></div>
    {target && <div><code>{current} → {target}</code></div>}
    <div>{effect.expected}</div>
    {action === 'accept' && current !== 'received' && <p>Перед принятием этап должен быть в состоянии <code>received</code>.</p>}
  </aside>;
}
