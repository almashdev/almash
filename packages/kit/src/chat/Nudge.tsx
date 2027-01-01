'use client';
import { useEffect, useRef, useState } from 'react';
import { nudgeAllowed, nudgeWait, type NudgeVisit } from './nudge-plan.ts';

// The bubble beside the chat button: one line about the page, with "Chat" and "No thanks". `off` while the chat is open or a conversation
// exists. It waits while a dialog (a game, a form) is open, while the visitor types and while the tab is hidden. An automated browser sees it
// only when a test asks: localStorage ak_nudge_test = the seconds of every wait.
const KEY = 'ak_nudge';
const read = (): NudgeVisit => {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as NudgeVisit | null; if (v && v.start > 0) return v; } catch { /* private mode */ }
  const v = { start: Date.now(), n: 0, last: 0 }; save(v); return v;
};
const save = (v: NudgeVisit) => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: no second line is planned */ } };
const kept = () => { try { return sessionStorage.getItem(KEY) !== null; } catch { return false; } };
const test = () => { try { return Number(localStorage.getItem('ak_nudge_test')) * 1000 || null; } catch { return null; } };
const busy = () => document.hidden || !!document.querySelector('[role="dialog"], dialog[open], [data-ak-modal]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');

export function ChatNudge({ name, path, lines, off, onChat }: { name: string; path: string; /** the lines for this page, the first one first */ lines: readonly string[] | null | undefined; off: boolean; onChat: (line: string) => void }) {
  const [line, setLine] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(lines); now.current = lines;
  const any = !!lines?.length;
  useEffect(() => {
    setLine(null);
    if (off && kept()) save({ ...read(), done: true });   // they opened the chat themselves
    if (off || !any || !nudgeAllowed(path) || (navigator.webdriver && !test())) return;
    let t: ReturnType<typeof setTimeout>;
    const plan = () => {
      const v = read(), wait = kept() ? nudgeWait(v, Date.now()) : null;
      if (wait === null) return;
      t = setTimeout(show, test() ?? Math.max(wait, 1000));
    };
    const show = () => {
      if (busy()) { t = setTimeout(show, test() ?? 10_000); return; }
      const v = read(), all = now.current ?? [];
      if (v.done || !all.length) return;
      save({ ...v, n: v.n + 1, last: Date.now() });
      setLine(all[v.n % all.length]!);
      plan();
    };
    plan();
    return () => clearTimeout(t);
  }, [off, any, path]);
  if (off) return null;
  const end = () => { save({ ...read(), done: true }); setLine(null); };
  // the region stays on the page, so a screen reader hears the line when it comes
  return (
    <div role="status" ref={box}>{line && (
      <div className="akch-nudge" data-testid="chat-nudge">
        <p><b>{name}</b> {line}</p>
        <div><button type="button" onClick={() => { const said = line; end(); onChat(said); }}>Chat</button><button type="button" className="akch-nudge__no" onClick={() => { const next = box.current?.parentElement?.querySelector<HTMLElement>('[data-ak-launch], .akch-launch'); end(); next?.focus(); }}>No thanks</button></div>
      </div>)}
    </div>);
}
