'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { askAbout, CARD, type ChatCard, type ChatUi } from './cards.ts';

// Live chat, the visitor's side (from CarmaCars features/live/ChatWidget.tsx, brand-neutral): a button in the corner, a
// panel with the conversation, "Talk to a person", and a way to leave a phone or email. POSTs to `endpoint` (the
// business route that calls visitorAction in ./server.ts); the conversation's secret lives in this browser only.
// Import '@almash/kit/chat/chat.css' once. `brand` is the name in the header; `placeholder` is the input hint.
type Msg = { id: number; sender: 'visitor' | 'ai' | 'staff' | 'system'; body: string; staff?: string | null; ui?: ChatUi | null };
type Poll = { ok: boolean; error?: string; number?: string; status?: string; staff_typing?: boolean; has_contact?: boolean; agent?: string | null; token?: string; choices?: string[]; greeting?: string | null; liked?: string[]; passed?: string[]; messages?: Msg[] };

const vidKey = (k: string) => `${k}_vid`;
const store = (k: string) => ({
  get: () => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (v: string | null) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } }
});
const vid = (k: string) => {
  const s = store(vidKey(k)); let v = s.get();
  if (!v) { v = crypto.randomUUID(); s.set(v); }
  return v;
};

export function ChatWidget({ brand, endpoint = '/api/chat', storageKey = 'ak_chat', page, item, placeholder = 'Write a message', emailOnly = false }: {
  brand: string; endpoint?: string; storageKey?: string; page?: string; item?: string; placeholder?: string; /** no phone line: only an email is asked for and taken */ emailOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [status, setStatus] = useState('ai');
  const [agent, setAgent] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [hasContact, setHasContact] = useState(false);
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(0);
  const [hello, setHello] = useState<{ greeting: string; choices: string[] } | null>(null);   // an empty chat of a business that has choices
  const [tastes, setTastes] = useState<{ liked: string[]; passed: string[] } | null>(null);   // null: this site keeps no likes
  const last = useRef(0);
  const touched = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; if (open) setUnread(0); }, [open]);

  const post = useCallback(async (body: Record<string, unknown>): Promise<Poll> => {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    return (await r.json()) as Poll;
  }, [endpoint]);

  const merge = useCallback((p: Poll) => {
    if (!p.ok) { if (p.error === 'not_found') { store(storageKey).set(null); setToken(null); setMsgs([]); last.current = 0; } return; }
    if (p.status) setStatus(p.status);
    setAgent(p.agent ?? null); setTyping(Boolean(p.staff_typing)); if (p.has_contact !== undefined) setHasContact(p.has_contact);
    const fresh = (p.messages ?? []).filter((m) => m.id > last.current);
    if (!fresh.length) return;
    last.current = Math.max(...fresh.map((m) => m.id));
    setMsgs((cur) => [...cur.filter((m) => m.id > 0), ...fresh]);
    if (!openRef.current) setUnread((n) => n + fresh.filter((m) => m.sender !== 'visitor').length);
  }, [storageKey]);

  // resume a conversation kept in this browser
  useEffect(() => { const t = store(storageKey).get(); if (t && /^[0-9a-f]{64}$/.test(t)) setToken(t); }, [storageKey]);
  // read new messages every few seconds while a conversation exists
  useEffect(() => {
    if (!token) return;
    let stop = false;
    const tick = async () => { try { const p = await post({ action: 'poll', token, after: last.current }); if (!stop) merge(p); } catch { /* try again next time */ } };
    void tick();
    const t = setInterval(tick, open ? 3000 : 15000);
    return () => { stop = true; clearInterval(t); };
  }, [token, open, post, merge]);
  const hasCards = !!msgs.at(-1)?.ui?.cards?.length, anyCards = msgs.some((m) => m.ui?.cards?.length);
  // the newest words stay in view; an answer with cards opens at its first line, not at its last card
  useEffect(() => {
    const box = log.current, last = msgs.at(-1);
    const el = last?.ui?.cards?.length ? box?.querySelector<HTMLElement>(`[data-msg="${last.id}"]`) : null;
    box?.scrollTo({ top: el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12 : box.scrollHeight });
  }, [msgs.length, open]);
  useEffect(() => { if (typing && !hasCards) log.current?.scrollTo({ top: log.current.scrollHeight }); }, [typing, hasCards]);
  useEffect(() => { if (open && !token && !hello) post({ action: 'hello', page: page ?? location.pathname }).then((p) => { if (p.ok && p.choices?.length) setHello({ greeting: p.greeting ?? '', choices: p.choices }); }).catch(() => undefined); }, [open, token, hello, post, page]);

  // what this chat liked and turned down is read once; a tap is shown at once and then kept
  useEffect(() => { if (token && anyCards) post({ action: 'taste', token }).then((p) => { if (p.ok && !touched.current) setTastes({ liked: p.liked ?? [], passed: p.passed ?? [] }); }).catch(() => undefined); }, [token, anyCards, post]);
  const taste = async (id: string, liked: boolean | null) => {
    const was = tastes?.liked.includes(id) ? true : tastes?.passed.includes(id) ? false : null;
    const show = (v: boolean | null) => setTastes((t) => ({ liked: [...(t?.liked ?? []).filter((x) => x !== id), ...(v === true ? [id] : [])], passed: [...(t?.passed ?? []).filter((x) => x !== id), ...(v === false ? [id] : [])] }));
    touched.current = true; setError(''); show(liked);
    const p = await post({ action: 'taste', token, item: id, liked }).catch(() => null);
    if (!p?.ok) { show(was); setError('That was not saved. Please try again.'); }
  };

  const ensure = async (): Promise<string | null> => {
    if (token) return token;
    const p = await post({ action: 'open', vid: vid(storageKey), page: page ?? location.pathname, item, greet: true });
    if (!p.ok || !p.token) { setError('Chat is not available right now. Please try again in a moment.'); return null; }
    store(storageKey).set(p.token); setToken(p.token); merge(p);
    return p.token;
  };

  const send = (e: React.FormEvent) => { e.preventDefault(); void say(text.trim(), true); };
  const say = async (t: string, typed = false) => {
    if (!t || busy) return;
    setBusy(true); setError('');
    const tok = await ensure();
    if (!tok) { setBusy(false); return; }
    setMsgs((c) => [...c, { id: -Date.now(), sender: 'visitor', body: t }]);
    if (typed) setText('');
    try { merge(await post({ action: 'send', token: tok, text: t, after: last.current })); }
    catch { setError('Your message did not send. Please try again.'); if (typed) setText(t); }
    setBusy(false);
  };
  const person = async () => { const tok = await ensure(); if (tok) merge(await post({ action: 'person', token: tok, after: last.current })); };
  const leave = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = contact.trim(); if (!v || !token) return;
    const p = await post(emailOnly || v.includes('@') ? { action: 'contact', token, email: v } : { action: 'contact', token, phone: v });
    if (p.ok) { setHasContact(true); setContact(''); } else setError(emailOnly ? 'That did not look like an email.' : 'That did not look like a phone number or an email.');
  };

  // the choices of the newest message only: an older question is answered already
  const newest = msgs.at(-1), choices = !newest ? (token ? [] : hello?.choices ?? []) : status === 'closed' || newest.sender === 'visitor' ? [] : newest.ui?.choices ?? [];

  return (
    <div className="akch" data-ak-float="br" data-ak-kind="chat" data-ak-slot="0" data-open={open ? 'true' : 'false'}>
      {open && (
        <section className="akch-panel" role="dialog" aria-label={`Chat with ${brand}`}>
          <header className="akch-head">
            <strong>{agent ? `${agent} from ${brand}` : brand}</strong>
            <button type="button" className="akch-x" aria-label="Close chat" onClick={() => setOpen(false)}>×</button>
          </header>
          <div className="akch-log" ref={log} role="log" aria-live="polite" aria-label="Messages" tabIndex={0}>
            {!msgs.length && !token && hello?.greeting && <p className="akch-msg akch-msg--them">{hello.greeting}</p>}
            {msgs.filter((m) => m.sender !== 'system').map((m) => [
              <p key={m.id} data-msg={m.id} className={`akch-msg akch-msg--${m.sender === 'visitor' ? 'me' : 'them'}`}>{m.body}</p>,
              m.ui?.cards?.length ? <Cards key={`c${m.id}`} cards={m.ui.cards} tastes={tastes} onTaste={taste} onSay={say} busy={busy} /> : null
            ])}
            {choices.length > 0 && <div className="akch-choices" role="group" aria-label="Choices">{choices.map((x) => <button key={x} type="button" disabled={busy} onClick={() => void say(x)}>{x}</button>)}</div>}
            {typing && <p className="akch-msg akch-msg--them akch-typing" aria-label="Typing">…</p>}
            {status === 'waiting' && <p className="akch-note">A team member will join soon.</p>}
            {status === 'closed' && <p className="akch-note">This chat is closed. Write a message to start again.</p>}
          </div>
          {!hasContact && token && msgs.length > 1 && (
            <form className="akch-contact" onSubmit={leave}>
              <label htmlFor="akch-contact">{emailOnly ? 'Your email, in case we get cut off' : 'Phone or email, in case we get cut off'}</label>
              <div><input id="akch-contact" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" /><button type="submit">Save</button></div>
            </form>
          )}
          {error && <p className="akch-error" role="alert">{error}</p>}
          <form className="akch-form" onSubmit={send}>
            <textarea value={text} rows={2} maxLength={2000} placeholder={placeholder} aria-label="Your message"
              onChange={(e) => { setText(e.target.value); if (token) void post({ action: 'typing', token }).catch(() => undefined); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            <div className="akch-actions">
              {status === 'ai' && <button type="button" className="akch-link" onClick={person}>Talk to a person</button>}
              <button type="submit" disabled={busy || !text.trim()}>Send</button>
            </div>
          </form>
        </section>
      )}
      <button type="button" className="akch-launch" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Close' : 'Chat'}{!open && unread > 0 && <span className="akch-badge">{unread}</span>}
      </button>
    </div>
  );
}

function Cards({ cards, tastes, onTaste, onSay, busy }: { cards: ChatCard[]; tastes: { liked: string[]; passed: string[] } | null; onTaste: (id: string, liked: boolean | null) => Promise<void>; onSay: (words: string) => void; busy: boolean }) {
  const [saving, setSaving] = useState<string[]>([]);
  // one save at a time for a card, and the keyboard stays on it when its buttons change
  const set = (e: React.MouseEvent, id: string, liked: boolean | null) => {
    if (saving.includes(id)) return;
    const li = e.currentTarget.closest('li'), button = e.currentTarget;
    setSaving((s) => [...s, id]);
    void onTaste(id, liked).finally(() => setSaving((s) => s.filter((x) => x !== id)));
    setTimeout(() => { if (!button.isConnected) li?.querySelector('button')?.focus(); });
  };
  return (
    <ul className="akch-cards">
      {cards.map((c) => {
        const liked = !!tastes?.liked.includes(c.id);
        if (tastes?.passed.includes(c.id)) return <li key={c.id} className="akch-card akch-card--no"><span><b>{c.name}</b> {CARD.passed}</span><button type="button" className="akch-link" aria-label={`${CARD.undo}: ${c.name}`} onClick={(e) => set(e, c.id, null)}>{CARD.undo}</button></li>;
        return (
          <li key={c.id} className="akch-card">
            {c.photo && <img src={c.photo} alt="" width={84} height={84} loading="lazy" />}
            <p className="akch-card__name">{c.name}</p>
            {c.meta && <p>{c.meta}</p>}
            {c.price && <p className="akch-card__price">{c.price}</p>}
            {tastes && <div className="akch-card__row">
              <button type="button" data-on={liked} aria-label={`${liked ? CARD.liked : CARD.like}: ${c.name}`} onClick={(e) => set(e, c.id, liked ? null : true)}>{liked ? CARD.liked : CARD.like}</button>
              <button type="button" aria-label={`${CARD.pass}: ${c.name}`} onClick={(e) => set(e, c.id, false)}>{CARD.pass}</button>
            </div>}
            <div className="akch-card__row">
              {c.href && <a href={c.href} aria-label={`${CARD.view}: ${c.name}`}>{CARD.view}</a>}
              <button type="button" className="akch-card__ask" aria-label={`${CARD.ask}: ${c.name}`} disabled={busy} onClick={() => onSay(askAbout(c))}>{CARD.ask}</button>
            </div>
          </li>);
      })}
    </ul>
  );
}
