'use client';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { askCount, askNext, askOrder, doubtWords, heldWhy, needsPerson, ownerWords, totalOwed, type CollectPage, type CollectWords } from './model.ts';

// Who owes, and who is not asked (REQ-161): for Finance and Admins. A tap on a row opens its details and "Stop asking". `endpoint` is the
// business route that calls collectAction (./server.ts). `link` opens the customer's own record. Styles: @almash/kit/collect/collect.css.
type Said = { ok: boolean; error?: string; data?: unknown };
async function send(endpoint: string, body: Record<string, unknown>): Promise<Said> {
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    return (await r.json()) as Said;
  } catch { return { ok: false, error: 'No connection. Try again.' }; }
}
const SWITCHES = [['ask', 'The finance agent asks for what is owed'], ['cash', 'A To do when somebody says they paid cash'], ['disputes', 'The agent answers card disputes with a complete file']] as const;

export function CollectList({ endpoint = '/api/staff/collect', money, day, link, start = null, every = 60_000 }: CollectWords & { endpoint?: string; link?: (person: string) => string; /** the page read on the server */ start?: CollectPage | null; /** how often it asks for news, ms */ every?: number }) {
  const id = useId(), [page, setPage] = useState<CollectPage | null>(start), [tab, setTab] = useState<'asked' | 'held'>('asked'), [open, setOpen] = useState<string | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await send(endpoint, { action: 'read' }); if (r.ok) { setPage(r.data as CollectPage); } else setError(r.error ?? ''); }, [endpoint]);
  useEffect(() => { if (!start) void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, every); return () => clearInterval(t); }, [load, every, start]);
  const act = async (body: Record<string, unknown>) => { setBusy(true); setError(''); const r = await send(endpoint, body); if (r.ok) { setOpen(null); await load(); } else setError(r.error ?? ''); setBusy(false); };
  const stop = (person: string) => (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void act({ action: 'stop', person, why: String(new FormData(e.currentTarget).get('why') ?? '') }); };

  if (!page) return <div className="akc"><p role={error ? 'alert' : 'status'}>{error || 'One moment.'}</p></div>;
  const w = { money, day }, rows = askOrder(page.asked), todo = rows.filter(needsPerson).length;
  return (
    <div className="akc">
      <dl className="akc-top"><div><dt>Owed now</dt><dd>{money(totalOwed(rows))}</dd></div><div><dt>Needs a person</dt><dd>{todo}</dd></div></dl>
      <p className="akc-quiet">{ownerWords(page)}</p>
      {page.disputes.length ? <ul>{page.disputes.map((d) => <li key={d.id} className="akc-held" data-todo>
        <span className="akc-name">Card dispute <small>{d.number ?? d.id}</small></span><strong>{money(d.cents)}</strong><span className="akc-next">{doubtWords(d, w)}</span>
        <button type="button" className="akc-b" disabled={busy} onClick={() => void act({ action: 'dispute', dispute: d.id, sent: true })}>It went out</button>
        <button type="button" className="akc-b" disabled={busy} onClick={() => void act({ action: 'dispute', dispute: d.id, sent: false })}>It did not go out</button>
      </li>)}</ul> : null}
      <div className="akc-tabs" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === 'asked'} onClick={() => setTab('asked')}>Who owes ({rows.length})</button>
        <button type="button" aria-pressed={tab === 'held'} onClick={() => setTab('held')}>Not asked ({page.held.length})</button>
      </div>
      {error ? <p role="alert" className="akc-error">{error}</p> : null}
      {tab === 'asked' ? (rows.length ? <ul>{rows.map((r) => {
        const on = open === r.person, box = `${id}-${r.person}`;
        return <li key={r.person} data-todo={needsPerson(r) || undefined}>
          <button type="button" className="akc-row" aria-expanded={on} aria-controls={box} onClick={() => setOpen(on ? null : r.person)}>
            <span className="akc-name">{r.name ?? r.numbers}</span><strong>{money(r.cents)}</strong><span className="akc-next">{askNext(r, page, w)}</span>
          </button>
          <div id={box} hidden={!on} className="akc-more">
            <p>{r.numbers}. {askCount(r, page.max_asks, w)}.</p>
            {link ? <a className="akc-b" href={link(r.person)}>Open the customer</a> : null}
            <form onSubmit={stop(r.person)}><label htmlFor={`${box}-why`}>Why should nobody ask?</label><input id={`${box}-why`} name="why" required minLength={3} maxLength={300} autoComplete="off" /><button type="submit" className="akc-b" disabled={busy}>Stop asking</button></form>
          </div>
        </li>;
      })}</ul> : <p>Nobody owes anything now.</p>)
        : page.held.length ? <ul>{page.held.map((h) => <li key={h.item} className="akc-held">
          <span className="akc-name">{link ? <a href={link(h.person)}>{h.name ?? h.number}</a> : h.name ?? h.number} <small>{h.number}</small></span><strong>{money(h.cents)}</strong><span className="akc-next">{heldWhy(h)}</span>
          {h.stop ? <button type="button" className="akc-b" disabled={busy} onClick={() => void act({ action: 'resume', id: h.stop!.id })}>Ask again</button> : null}
          {h.gave_back ? <button type="button" className="akc-b" disabled={busy} title={`We gave back ${money(h.gave_back)}`} onClick={() => void act({ action: 'owed', item: h.item, gave_back: h.gave_back })}>It is owed</button> : null}
        </li>)}</ul> : <p>Everybody who owes is asked.</p>}
      {page.admin ? <details className="akc-settings"><summary>Settings</summary>{SWITCHES.map(([what, label]) => {
        const on = what === 'ask' ? page.on : what === 'cash' ? page.cash_on : page.disputes_on;
        return <label key={what}><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={() => void act({ action: 'switch', what, on: !on })} />{label}</label>;
      })}</details> : null}
    </div>
  );
}
