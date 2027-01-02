'use client';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from '../ui/Link.tsx';
import { CHANNEL_WORD, INBOX_EMPTY, INBOX_TABS, answerSubject, at, inboxInAddress, goesOut, newestShown, waitFor, wayFirst, wayNow, type InboxLine, type InboxList, type InboxTab, type InboxThread, type InboxWay } from './model.ts';

// One inbox for staff (REQ-150): who waits first, then the newest. A tap opens the conversation with every message of that person, and the
// answer goes out the way it came in. `endpoint` is the business route that calls inboxAction (./server.ts). Styles: @almash/kit/inbox/inbox.css.
type Said = { ok: boolean; error?: string; data?: unknown };
export async function askInbox(endpoint: string, body: Record<string, unknown>): Promise<Said> {
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    return (await r.json()) as Said;
  } catch { return { ok: false, error: 'No connection. Try again.' }; }
}

export function Inbox({ endpoint = '/api/staff/inbox', subject = '', every = 10_000 }: { endpoint?: string; /** the subject of a first email */ subject?: string; /** how often it asks for news, ms */ every?: number }) {
  const id = useId(), [tab, setTab] = useState<InboxTab>('waiting'), [q, setQ] = useState(''), [list, setList] = useState<InboxList | null>(null), [from, setFrom] = useState(0);
  const [sel, setSel] = useState<string | null>(null), [thread, setThread] = useState<InboxThread | null>(null), [error, setError] = useState('');
  const asked = useRef(0), openKey = useRef<string | null>(null), head = useRef<HTMLHeadingElement>(null);

  const loadList = useCallback(async () => {
    const n = ++asked.current, r = await askInbox(endpoint, { action: 'read', what: 'list', tab, q: q.trim(), from });
    if (n !== asked.current) return; // an older answer never replaces a newer one
    if (r.ok) { setList(r.data as InboxList); setError(''); } else setError(r.error ?? '');
  }, [endpoint, tab, q, from]);
  const loadThread = useCallback(async (c: string) => {
    const r = await askInbox(endpoint, { action: 'read', what: 'thread', c });
    if (openKey.current !== c) return;
    if (r.ok) { setThread(r.data as InboxThread); setError(''); } else setError(r.error ?? '');
  }, [endpoint]);
  const open = useCallback((c: string | null, push = true) => {
    openKey.current = c; setSel(c); setThread(null); setError('');
    if (push) window.history.pushState(null, '', c ? `?c=${encodeURIComponent(c)}` : window.location.pathname);
    if (c) void loadThread(c);
  }, [loadThread]);

  useEffect(() => { // a To do or an alert opens one conversation, and Back closes it
    const read = () => open(inboxInAddress(window.location.search), false);
    read(); window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [open]);
  useEffect(() => { const t = setTimeout(loadList, q ? 300 : 0); return () => clearTimeout(t); }, [loadList, q]);
  useEffect(() => {
    const t = setInterval(() => { if (document.hidden) return; void loadList(); if (openKey.current) void loadThread(openKey.current); }, every);
    return () => clearInterval(t);
  }, [loadList, loadThread, every]);
  const shown = thread?.c;
  useEffect(() => { if (shown) head.current?.focus({ preventScroll: true }); }, [shown]);

  const act = async (p: Record<string, unknown>): Promise<boolean> => {
    setError('');
    const r = await askInbox(endpoint, p);
    if (!r.ok) { setError(r.error ?? 'That did not work.'); return false; }
    // linking changes the key of the thread: follow it
    const c = (r.data as { c?: string } | undefined)?.c ?? openKey.current;
    if (c && c !== openKey.current) { openKey.current = c; setSel(c); window.history.replaceState(null, '', `?c=${encodeURIComponent(c)}`); }
    await Promise.all([loadList(), c ? loadThread(c) : null]);
    return true;
  };
  const counts: Partial<Record<InboxTab, number>> = list?.counts ?? {};

  return (
    <div className="aki" data-open={sel ? 'true' : 'false'}>
      <section className="aki-list" aria-label="Conversations">
        <input type="search" className="aki-field" aria-label="Find a conversation" placeholder="Name, email, phone or words" maxLength={80} value={q} onChange={(e) => { setQ(e.target.value); setFrom(0); }} />
        {!q.trim() && <div className="aki-tabs" role="group" aria-label="Show">
          {INBOX_TABS.filter(([k]) => k !== 'link' || counts.link || tab === k).map(([k, w]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTab(k); setFrom(0); setList(null); }}>{w}{counts[k] ? ` ${counts[k]}` : ''}</button>)}
        </div>}
        {error && !sel && <p role="alert" className="aki-bad">{error}</p>}
        {!list ? <p className="aki-quiet" role="status">{error ? '' : 'Loading'}</p> : !list.rows.length ? <p className="aki-quiet">{q.trim() ? 'No conversation has that.' : INBOX_EMPTY[tab]}</p> : (
          <ul>{list.rows.map((r) => (
            <li key={r.c}><button type="button" aria-current={r.c === sel || undefined} data-unread={r.unread || undefined} onClick={() => open(r.c)}>
              <span className="aki-top"><strong>{r.name ?? 'Visitor'}</strong><time dateTime={r.at ?? undefined}>{at(r.at)}</time></span>
              <span className="aki-words">{r.ours ? 'You: ' : ''}{r.words}</span>
              <span className="aki-tags">{r.waits && <b className="aki-wait">Waits {waitFor(r.since)}</b>}{r.channels.map((c) => <i key={c}>{CHANNEL_WORD[c] ?? c}</i>)}{r.guess && <i>May be {r.guess}</i>}{r.with && <i>{r.with}</i>}</span>
            </button></li>))}
          </ul>)}
        {(from > 0 || list?.more) && <div className="aki-row">{from > 0 && <button type="button" className="aki-b" onClick={() => setFrom(Math.max(0, from - 50))}>Newer</button>}{list?.more && <button type="button" className="aki-b" onClick={() => setFrom(from + 50)}>Older</button>}</div>}
      </section>
      <section className="aki-thread" aria-label="Conversation">
        {sel && <button type="button" className="aki-b aki-back" onClick={() => open(null)}>All conversations</button>}
        {error && sel && <p role="alert" className="aki-bad">{error}</p>}
        {!sel ? <p className="aki-quiet">Choose a conversation.</p> : !thread ? <p className="aki-quiet" role="status">{error ? '' : 'Loading'}</p> : (
          <>
            <header>
              <h2 ref={head} tabIndex={-1}>{thread.card?.url ? <Link href={thread.card.url}>{thread.name}</Link> : thread.name ?? 'Visitor'}</h2>
              {thread.waits && <b className="aki-wait">Waits {waitFor(thread.since)}</b>}
              {(thread.card?.records ?? []).map((r) => (r.url ? <Link key={r.label} className="aki-rec" href={r.url}>{r.label}{r.status ? `, ${r.status}` : ''}</Link> : <span key={r.label} className="aki-rec">{r.label}</span>))}
              {(thread.can_take || thread.can_done) && <div className="aki-row">
                {thread.can_take && (!thread.mine ? <button type="button" className="aki-b" onClick={() => act({ action: 'do', do: 'take', c: thread.c })}>{thread.with ? `Take from ${thread.with}` : 'Take it'}</button> : <button type="button" className="aki-b" onClick={() => act({ action: 'do', do: 'release', c: thread.c })}>Give back</button>)}
                {thread.waits && thread.can_done && <button type="button" className="aki-b" onClick={() => act({ action: 'do', do: 'done', c: thread.c, at: newestShown(thread.lines) })}>No answer needed</button>}
              </div>}
            </header>
            {thread.can_link && <Belongs key={thread.c} t={thread} endpoint={endpoint} act={act} />}
            <Lines lines={thread.lines} more={thread.more} />
            {thread.ways.length > 0 && <Answer key={`a${thread.c}`} t={thread} subject={subject} act={act} id={id} />}
          </>)}
      </section>
    </div>
  );
}

/** Whom it belongs to: yes or no to a suggestion, a search, and "Not theirs" for one that was joined. Nothing here sends anything. */
function Belongs({ t, endpoint, act }: { t: InboxThread; endpoint: string; act: (p: Record<string, unknown>) => Promise<boolean> }) {
  const [q, setQ] = useState(''), [found, setFound] = useState<Array<{ key: string; label: string; detail?: string }> | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setFound(null); return; }
    let on = true;
    const h = setTimeout(async () => { const r = await askInbox(endpoint, { action: 'read', what: 'find', q }); if (on && r.ok) setFound(r.data as typeof found); }, 300);
    return () => { on = false; clearTimeout(h); };
  }, [q, endpoint]);
  const link = (to: string) => act({ action: 'do', do: 'link', c: t.c, to }), joined = t.parts.filter((p) => p.link);
  return (
    <>
      {t.guess && <div className="aki-guess"><p>Is this {t.guess.label ?? 'the same person'}?</p><button type="button" className="aki-b aki-b--on" onClick={() => link(t.guess!.key)}>Yes, link</button><button type="button" className="aki-b" onClick={() => act({ action: 'do', do: 'unlink', c: t.c })}>Not them</button></div>}
      {(!t.person || joined.length > 0) && <details className="aki-more">
        <summary>{t.person ? 'Linked conversations' : 'Link to a customer'}</summary>
        {!t.person && <input type="search" className="aki-field" aria-label="Find a customer or a lead" placeholder="Name, email or phone" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />}
        {found && (found.length ? <ul>{found.filter((f) => f.key !== t.c).map((f) => <li key={f.key}><button type="button" className="aki-b" onClick={() => link(f.key)}>{f.label}{f.detail ? `, ${f.detail}` : ''}</button></li>)}</ul> : <p className="aki-quiet">Nobody by that name.</p>)}
        {joined.length > 0 && <ul>{joined.map((p) => <li key={p.conv} className="aki-row"><span>{CHANNEL_WORD[p.channel] ?? p.channel}, {at(p.at)}</span><button type="button" className="aki-b" onClick={() => act({ action: 'do', do: 'unlink', conv: p.conv, c: p.conv })}>Not theirs</button></li>)}</ul>}
      </details>}
    </>
  );
}

export function Lines({ lines, more }: { lines: readonly InboxLine[]; more: boolean }) {
  const box = useRef<HTMLDivElement>(null), last = lines.length ? `${lines.length}${lines[lines.length - 1]!.at}` : '';
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; }, [last]);
  return (
    <div className="aki-log" ref={box} role="log" aria-label="Messages" tabIndex={0}>
      {more && <p className="aki-quiet">The newest 200 messages.</p>}
      {lines.map((l, i) => (
        <div key={`${l.conv}${l.at}${i}`} className={`aki-msg ${l.note ? 'aki-msg--note' : l.sent ? 'aki-msg--us' : 'aki-msg--them'}`}>
          {l.subject && l.subject !== lines[i - 1]?.subject && <strong>{l.subject}</strong>}
          {l.body && <p>{l.body}</p>}
          <small>{[l.note ? 'Only staff' : CHANNEL_WORD[l.channel] ?? l.channel, l.sent ? l.who : null, at(l.at)].filter(Boolean).join(', ')}{l.state && <b data-going={goesOut(l.state)}>{l.state}</b>}</small>
        </div>))}
    </div>
  );
}

function Answer({ t, subject: start, act, id }: { t: InboxThread; subject: string; act: (p: Record<string, unknown>) => Promise<boolean>; id: string }) {
  const [by, setBy] = useState(() => wayFirst(t)?.channel), [text, setText] = useState(''), [subject, setSubject] = useState<string | null>(null), [busy, setBusy] = useState(false), [missing, setMissing] = useState('');
  const [held, setHeld] = useState<InboxWay | null>(null);
  const way = wayNow(t.ways, by, held)!, title = subject ?? answerSubject(t.lines, start);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const need = [way.channel === 'email' && !title.trim() && 'a subject', text.trim().length < (way.channel === 'email' ? 2 : 1) && 'a message'].filter(Boolean).join(' and ');
    setMissing(need ? `Write ${need} first.` : '');
    if (need) return;
    setBusy(true);
    const ok = await act(way.channel === 'email' ? { action: 'email', id: way.id, to: way.to, subject: title, body: text } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id, body: text });
    setBusy(false);
    setHeld(null); // refused because their address changed: it shows the new one now
    if (ok) { setText(''); setSubject(null); } // refused: what was typed stays
  };
  return (
    <form className="aki-answer" onSubmit={send} noValidate>
      {t.ways.length > 1 && <div className="aki-tabs" role="group" aria-label="Answer by">{t.ways.map((w) => <button key={w.channel} type="button" aria-pressed={w.channel === way.channel} onClick={() => { setBy(w.channel); setHeld(text ? w : null); }}>{CHANNEL_WORD[w.channel]}</button>)}</div>}
      {way.channel === 'email' && <><label htmlFor={`${id}s`}>Subject</label><input id={`${id}s`} className="aki-field" value={title} maxLength={200} onChange={(e) => setSubject(e.target.value)} /></>}
      <label htmlFor={`${id}b`}>{way.channel === 'chat' ? 'Answer in the chat' : `${CHANNEL_WORD[way.channel]} to ${way.to ?? 'them'}`}</label>
      <textarea id={`${id}b`} className="aki-field" rows={3} value={text} maxLength={way.channel === 'email' ? 20000 : 2000} onChange={(e) => { const v = e.target.value; setText(v); setHeld((h) => (v ? h ?? way : null)); }} />
      <div className="aki-row"><button type="submit" className="aki-b aki-b--on" disabled={busy}>{busy ? 'Sending' : 'Send'}</button>{missing && <p role="alert" className="aki-bad">{missing}</p>}</div>
    </form>
  );
}
