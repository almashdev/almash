'use client';
import { useEffect, useRef, useState } from 'react';
import { askAbout, CARD, tasteOf, type ChatCard, type Tastes } from './cards.ts';
import { ChatNudge } from './Nudge.tsx';
import { useVisitorChat } from './useVisitorChat.ts';
import { CHAT_WORDS as W, chatTitle, shownMessages, type Poll } from './visitor-state.ts';

// Live chat, the visitor's side (from CarmaCars features/live/ChatWidget.tsx, brand-neutral): a button in the corner, a
// panel with the conversation, "Talk to a person", and a way to leave a phone or email. POSTs to `endpoint` (the
// business route that calls visitorAction in ./server.ts); the conversation's secret lives in this browser only.
// Import '@almash/kit/chat/chat.css' once. `brand` is the name in the header; `placeholder` is the input hint.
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

export function ChatWidget({ brand, endpoint = '/api/chat', storageKey = 'ak_chat', page, item, placeholder = 'Write a message', emailOnly = false, nudges }: {
  brand: string; endpoint?: string; storageKey?: string; page?: string; item?: string; placeholder?: string; /** no phone line: only an email is asked for and taken */ emailOnly?: boolean;
  /** the lines the chat says first on a page, up to four in a visit; none: it stays silent there */ nudges?: (path: string) => readonly string[] | null }) {
  const [open, setOpen] = useState(false), [said, setSaid] = useState('');   // said: the line that opened the chat
  const log = useRef<HTMLDivElement>(null);
  const { token, msgs, status, agent, typing, unread, text, contact, setContact, busy, error, hello, tastes, taste, choices, asks, type, send, say, person, leave } = useVisitorChat({
    post: async (body) => (await (await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })).json()) as Poll,
    keep: store(storageKey), vid: () => vid(storageKey), page: () => page ?? location.pathname, item, open, emailOnly });
  const hasCards = !!msgs.at(-1)?.ui?.cards?.length;
  // the newest words stay in view; an answer with cards opens at its first line, not at its last card
  useEffect(() => {
    const box = log.current, last = msgs.at(-1);
    const el = last?.ui?.cards?.length ? box?.querySelector<HTMLElement>(`[data-msg="${last.id}"]`) : null;
    box?.scrollTo({ top: el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12 : box.scrollHeight });
  }, [msgs.length, open]);
  useEffect(() => { if (typing && !hasCards) log.current?.scrollTo({ top: log.current.scrollHeight }); }, [typing, hasCards]);

  return (
    <div className="akch" data-ak-float="br" data-ak-kind="chat" data-ak-slot="0" data-open={open ? 'true' : 'false'}>
      {open && (
        <section className="akch-panel" role="dialog" aria-label={`Chat with ${brand}`}>
          <header className="akch-head">
            <strong>{chatTitle(brand, agent)}</strong>
            <button type="button" className="akch-x" aria-label="Close chat" onClick={() => setOpen(false)}>×</button>
          </header>
          <div className="akch-log" ref={log} role="log" aria-live="polite" aria-label="Messages" tabIndex={0}>
            {said ? <p className="akch-msg akch-msg--them">{said}</p> : !msgs.length && !token && hello?.greeting && <p className="akch-msg akch-msg--them">{hello.greeting}</p>}
            {shownMessages(msgs).map((m) => [
              <p key={m.id} data-msg={m.id} className={`akch-msg akch-msg--${m.sender === 'visitor' ? 'me' : 'them'}`}>{m.body}</p>,
              m.ui?.cards?.length ? <Cards key={`c${m.id}`} cards={m.ui.cards} tastes={tastes} onTaste={taste} onSay={say} busy={busy} /> : null
            ])}
            {choices.length > 0 && <div className="akch-choices" role="group" aria-label="Choices">{choices.map((x) => <button key={x} type="button" disabled={busy} onClick={() => void say(x)}>{x}</button>)}</div>}
            {typing && <p className="akch-msg akch-msg--them akch-typing" aria-label="Typing">…</p>}
            {status === 'waiting' && <p className="akch-note">{W.waiting}</p>}
            {status === 'closed' && <p className="akch-note">{W.closed}</p>}
          </div>
          {asks && (
            <form className="akch-contact" onSubmit={(e) => { e.preventDefault(); void leave(); }}>
              <label htmlFor="akch-contact">{emailOnly ? W.contactEmail : W.contact}</label>
              <div><input id="akch-contact" required value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" /><button type="submit">Save</button></div>
            </form>
          )}
          {error && <p className="akch-error" role="alert">{error}</p>}
          <form className="akch-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea value={text} rows={2} maxLength={2000} placeholder={placeholder} aria-label={W.yours}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            <div className="akch-actions">
              {status === 'ai' && <button type="button" className="akch-link" onClick={() => void person()}>{W.person}</button>}
              <button type="submit" disabled={busy || !text.trim()}>Send</button>
            </div>
          </form>
        </section>
      )}
      {nudges && page && <ChatNudge name={brand} path={page} lines={nudges(page)} off={open || !!token} onChat={(line) => { setSaid(line); setOpen(true); }} />}
      <button type="button" className="akch-launch" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Close' : 'Chat'}{!open && unread > 0 && <span className="akch-badge">{unread}</span>}
      </button>
    </div>
  );
}

function Cards({ cards, tastes, onTaste, onSay, busy }: { cards: ChatCard[]; tastes: Tastes | null; onTaste: (id: string, liked: boolean | null) => Promise<void>; onSay: (words: string) => void; busy: boolean }) {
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
        const kept = tasteOf(tastes, c.id), liked = kept === true;
        if (kept === false) return <li key={c.id} className="akch-card akch-card--no"><span><b>{c.name}</b> {CARD.passed}</span><button type="button" className="akch-link" aria-label={`${CARD.undo}: ${c.name}`} onClick={(e) => set(e, c.id, null)}>{CARD.undo}</button></li>;
        return (
          <li key={c.id} className="akch-card">
            {c.photo && <img src={c.photo} alt="" width={84} height={84} loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} />}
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
