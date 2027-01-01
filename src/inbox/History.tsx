'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from '../ui/Link.tsx';
import { askInbox } from './Inbox.tsx';
import { CHANNEL_WORD, HISTORY_KINDS, at, goesOut, updateTitle, type HistoryRow } from './model.ts';

// Everything of one customer, newest first (REQ-150): messages on every channel, their work, the updates we sent and their visits to the
// site. For the customer's page. `person` is the key the business uses for a customer.
const KIND: Record<HistoryRow['kind'], string> = { message: 'Message', site: 'Site', update: 'Update', work: 'Work' };
export function History({ person, endpoint = '/api/staff/inbox', titles }: { person: string; endpoint?: string; /** the words for the code of an update */ titles?: Readonly<Record<string, string>> }) {
  const [only, setOnly] = useState(''), [rows, setRows] = useState<HistoryRow[] | null>(null), [more, setMore] = useState(false), [error, setError] = useState('');
  const load = useCallback(async (before?: string) => {
    const r = await askInbox(endpoint, { action: 'read', what: 'history', person, only, before });
    if (!r.ok) { setError(r.error ?? ''); return; }
    const d = r.data as { rows: HistoryRow[]; more: boolean };
    setError(''); setMore(d.more); setRows((was) => (before ? [...(was ?? []), ...d.rows] : d.rows));
  }, [endpoint, person, only]);
  useEffect(() => { setRows(null); void load(); }, [load]);
  return (
    <div className="aki-history">
      <div className="aki-tabs" role="group" aria-label="Show">{HISTORY_KINDS.map(([k, w]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>{w}</button>)}</div>
      {error && <p role="alert" className="aki-bad">{error}</p>}
      {!rows ? <p className="aki-quiet" role="status">{error ? '' : 'Loading'}</p> : !rows.length ? <p className="aki-quiet">Nothing yet.</p> : (
        <ol>{rows.map((r, i) => (
          <li key={`${r.at}${i}`}>
            <small>{at(r.at)}</small>
            <div>
              <span>{r.channel ? `${CHANNEL_WORD[r.channel] ?? r.channel} ${r.note ? 'note' : r.sent ? `from ${r.who ?? 'us'}` : 'from them'}` : KIND[r.kind]}</span>{r.state && <b data-going={goesOut(r.state)}>{r.state}</b>}
              {r.kind === 'update' ? <strong>{updateTitle(r.title, titles)}</strong> : r.title && (r.url ? <Link href={r.url}>{r.title}</Link> : <strong>{r.title}</strong>)}
              {r.detail && (r.detail.length > 240 ? <details><summary>{r.detail.slice(0, 200)}...</summary><p>{r.detail}</p></details> : <p>{r.detail}</p>)}
            </div>
          </li>))}
        </ol>)}
      {more && <button type="button" className="aki-b" onClick={() => load(rows?.[rows.length - 1]?.at)}>Show more</button>}
    </div>
  );
}
