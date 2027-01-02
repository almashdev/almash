'use client';
import { useId, useState } from 'react';
import Link from '../ui/Link.tsx';
import { askHead, laterChoices, neededBy, type Ask, type AskList } from './model.ts';

export type AskSaid = { ok: boolean; error?: string; data?: unknown };
export async function sendAsk(endpoint: string, body: Record<string, unknown>): Promise<AskSaid & { status?: number }> {
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    return { ...((await r.json().catch(() => ({ ok: false }))) as AskSaid), status: r.status };
  } catch { return { ok: false, error: 'No connection. Try again.' }; }
}

// One question, as a person answers it: who it is about, what happened, what the agent would do, the answers to tap, room to type another, and the
// record. The full-screen page and the page an alert opens draw this one part.
export function AskCard({ q, list, endpoint, onSaid, onRecord, titleId }: { q: Ask; list: Pick<AskList, 'later' | 'morning'>; endpoint: string; /** after an answer, a put-off or a refusal */ onSaid: (r: AskSaid) => void; /** the full-screen page steps aside while the record is open */ onRecord?: () => void; titleId?: string }) {
  const field = useId(), [busy, setBusy] = useState<string | null>(null), [typing, setTyping] = useState(false), [text, setText] = useState(''), [error, setError] = useState('');
  const send = async (key: string, body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(key); setError('');
    const r = await sendAsk(endpoint, { action: 'do', id: q.id, ...body });
    setBusy(null);
    if (r.ok) setText(''); else setError(r.error ?? 'That did not work. Try again.');
    onSaid(r);
  };
  const need = neededBy(q);
  return (
    <div className="ask" data-testid="ask-card" aria-busy={!!busy}>
      <p className="ask__who"><b>{askHead(q)}</b>{q.who ? <> about <b>{q.who}</b></> : null}</p>
      <h1 className="ask__title" id={titleId} tabIndex={titleId ? -1 : undefined}>{q.title}</h1>
      {q.body && <p className="ask__body">{q.body}</p>}
      {q.advice && <p className="ask__advice"><b>Recommended:</b> {q.advice}</p>}
      {need && <p className="ask__small">{need}</p>}
      <div className="ask__answers">
        {q.options.map((o) => (
          <div key={o.key}>
            <button type="button" className={`ask-b${o.recommended ? ' ask-b--on' : ''}`} disabled={!!busy} onClick={() => void send(o.key, { do: 'answer', key: o.key })} data-testid={`ask-${o.key}`}>{busy === o.key ? 'Sending…' : o.label}</button>
            {o.note && <p className="ask__small">{o.note}</p>}
          </div>))}
        {q.allow_text && !typing && <button type="button" className="ask-b" disabled={!!busy} onClick={() => setTyping(true)} data-testid="ask-text">Type an answer</button>}
        {q.allow_text && typing && (
          <form className="ask__type" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void send('text', { do: 'answer', text: text.trim() }); else setError('Write your answer first.'); }}>
            <label htmlFor={field}>What should the agent do?</label>
            <textarea id={field} autoFocus rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} data-testid="ask-text-field" />
            <div className="ask__row"><button type="submit" className="ask-b ask-b--on" disabled={!!busy} data-testid="ask-text-send">{busy === 'text' ? 'Sending…' : 'Send'}</button>
              <button type="button" className="ask-b" onClick={() => { setTyping(false); setText(''); setError(''); }}>Back</button></div>
          </form>)}
      </div>
      {error && <p className="ask__error" role="alert">{error}</p>}
      {q.url && <p className="ask__row"><Link prefetch={false} className={`ask-b ask-b--small${q.todo ? ' ask-b--on' : ''}`} href={q.url} onClick={onRecord} data-testid="ask-open">{q.url_label || 'Open the record'}</Link></p>}
      <div className="ask__row"><span className="ask__small">Ask me again</span>
        {laterChoices(list).map((l) => <button key={l.in} type="button" className="ask-b ask-b--quiet" disabled={!!busy} onClick={() => void send(l.in, { do: 'later', in: l.in })} data-testid={`ask-later-${l.in}`}>{l.label}</button>)}
      </div>
    </div>
  );
}
