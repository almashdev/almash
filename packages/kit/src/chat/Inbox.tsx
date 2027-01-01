'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatInAddress } from './link.ts';
import { replyReach } from './reply-path.ts';

// Live chat, the staff inbox (from CarmaCars features/live/ChatInbox.tsx, brand-neutral). `endpoint` is the business
// route that calls staffAction in ./server.ts as the signed-in staff member. Lists the open chats (waiting first),
// shows one conversation, and lets staff reply, take, hand back, add a staff-only note and close. Refreshes every 4 s.
type Row = { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null;
  assigned_to: string | null; last_body: string | null; unread: number; needs_reply: boolean };
type Msg = { id: number; sender: string; body: string; staff: string | null; staff_only: boolean };
type Thread = { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null;
  lead_ref: string | null; /** the cards of the chat the visitor liked or turned down */ tastes?: Array<{ name: string; liked: boolean }>; /** mail to their address comes back */ email_stopped?: boolean; visitor_online: boolean; visitor_typing: boolean; messages: Msg[] };

const WORDS: Record<string, string> = { ai: 'Assistant', waiting: 'Waiting for a person', human: 'With a person', closed: 'Closed' };

export function ChatInbox({ endpoint = '/api/staff/chat' }: { endpoint?: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState('open');
  const [sel, setSel] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [error, setError] = useState('');
  // the reply shows the moment Send is pressed, marked until the server has it
  const [sending, setSending] = useState<{ id: string; body: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  // an alert links to one chat: open that chat, not the list
  useEffect(() => { const c = chatInAddress(window.location.search); if (c) setSel(c); }, []);
  const call = useCallback(async (body: Record<string, unknown>) => {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    return (await r.json()) as Record<string, unknown>;
  }, [endpoint]);
  const load = useCallback(async () => {
    try {
      // the open chat first: opening it takes its number off the list
      if (sel) { const t = await call({ action: 'thread', id: sel }); if (t.id) setThread(t as unknown as Thread); else if (t.error) setError(String(t.error)); }
      const i = await call({ action: 'inbox', status: filter });
      if (Array.isArray(i.chats)) setRows(i.chats as Row[]);
    } catch { setError('The chat list did not load. Trying again.'); }
  }, [call, filter, sel]);
  useEffect(() => { void load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [thread?.messages.length]);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setError('');
    const r = await call({ action, id: sel, ...extra });
    if (r.ok === false) setError(String(r.error ?? 'That did not work.')); else await load();
    return r.ok !== false;
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = text.trim(); if (!b || sending) return;
    if (note || !sel) { if (await act('note', { body: b })) setText(''); return; }
    setSending({ id: String(sel), body: b }); setText('');
    const ok = await act('reply', { body: b }).catch(() => { setError('Not sent.'); return false; });
    if (!ok) setText((typed) => (typed ? `${b}\n${typed}` : b)); // the words come back, ahead of anything typed since
    setSending(null);
  };

  const reach = replyReach(thread ?? {});
  return (
    <div className="akch-inbox">
      <aside className="akch-list" aria-label="Chats">
        <div className="akch-tabs" role="tablist">
          {['open', 'waiting', 'mine', 'closed'].map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>{f === 'mine' ? 'Mine' : f[0]!.toUpperCase() + f.slice(1)}</button>
          ))}
        </div>
        {rows.length === 0 && <p className="akch-empty">No chats here.</p>}
        <ul>
          {rows.map((r) => (
            <li key={r.id}><button className={r.id === sel ? 'is-on' : ''} onClick={() => { setSel(r.id); setThread(null); }}>
              <strong>{r.name ?? r.number}</strong> <span className="akch-st" data-status={r.status}>{r.needs_reply && r.status === 'human' ? 'Needs a reply' : WORDS[r.status] ?? r.status}</span>
              {r.unread > 0 && <span className="akch-badge">{r.unread}</span>}
              <small>{r.last_body}</small>
            </button></li>
          ))}
        </ul>
      </aside>
      <section className="akch-thread" aria-live="polite">
        {!thread ? <p className="akch-empty">{sel ? 'Loading…' : 'Choose a chat.'}</p> : (
          <>
            <header>
              <h2>{thread.name ?? thread.number} <span className="akch-st" data-status={thread.status}>{WORDS[thread.status]}</span></h2>
              <p>{[thread.email, thread.phone, thread.page].filter(Boolean).join(' · ') || 'No contact yet'}{thread.visitor_online ? ' · on the site now' : ''}</p>
              {thread.reason && <p className="akch-reason">Handed over: {thread.reason}</p>}
              {[true, false].map((yes) => { const l = (thread.tastes ?? []).filter((t) => t.liked === yes); return l.length ? <p key={String(yes)}><strong>{yes ? 'Likes' : 'Not for them'}:</strong> {l.map((t) => t.name).join(', ')}</p> : null; })}
              <div className="akch-actions">
                {thread.status !== 'human' && thread.status !== 'closed' && <button onClick={() => act('take')}>Take this chat</button>}
                {thread.status === 'human' && <button onClick={() => act('release')}>Hand back</button>}
                {thread.status !== 'closed' ? <button onClick={() => act('close')}>Close</button> : <button onClick={() => act('reopen')}>Reopen</button>}
              </div>
            </header>
            <div className="akch-log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
              {thread.messages.map((m) => (
                <p key={m.id} className={`akch-msg akch-msg--${m.sender === 'visitor' ? 'them' : 'me'}${m.staff_only ? ' akch-msg--note' : ''}`}>
                  {m.staff_only && <em>Staff only: </em>}{m.sender === 'staff' && m.staff ? <strong>{m.staff}: </strong> : null}{m.body}
                </p>
              ))}
              {sending && sending.id === String(sel) && <p className="akch-msg akch-msg--me akch-msg--sending" data-testid="chat-sending">{sending.body}<small> Sending</small></p>}
              {thread.visitor_typing && <p className="akch-msg akch-msg--them akch-typing">…</p>}
            </div>
            {error && <p className="akch-error" role="alert">{error}</p>}
            {thread.status !== 'closed' && (
              <form className="akch-form" onSubmit={send}>
                {!note && <p className={`akch-reach${reach.ok ? '' : ' akch-reach--no'}`} data-testid="chat-reach">{reach.text}</p>}
                <textarea rows={2} value={text} aria-label={note ? 'Staff-only note' : 'Reply'} placeholder={note ? 'A note only staff see' : 'Reply to the visitor'}
                  onChange={(e) => { setText(e.target.value); if (!note) void act('typing'); }} />
                <label><input type="checkbox" checked={note} onChange={(e) => setNote(e.target.checked)} /> Staff-only note</label>
                <button type="submit" disabled={!text.trim() || !!sending}>{note ? 'Add note' : 'Send'}</button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
