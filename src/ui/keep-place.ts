'use client';
import { useEffect } from 'react';

// REQ-135. A form whose action answers with a redirect to its own page throws the person to the top of it: the framework scrolls up after
// every redirect, and a refusal loses all they typed. In a list (tick a line, answer a row) they lose their place at every press. Mount <KeepPlace /> once in a portal layout.

type Sent = { path: string; y: number; at: number };

/** Does the page go back to where the person was? Only on the page they sent from, within ten seconds, when it moved up by itself. */
export function keepsPlace(sent: Sent | null, now: { path: string; y: number; at: number; news: boolean }): boolean {
  return !!sent && now.path === sent.path && now.at - sent.at < 10_000 && now.y < sent.y && !now.news;
}

/** Is the whole page the answer to a refused form? Then the same words again are a new refusal, not one of another form that still stands. */
export const pageRefuses = (search: string): boolean => /[?&](error|problem)=|[?&]ok=(0|false|no)(&|$)/.test(search);

/** Typing words or a number means the person is at another place by now. A tick or a pick does not: in a list one row quickly follows the other. */
export const movesOn = (tag: string, type: string): boolean => tag === 'TEXTAREA' || (tag === 'INPUT' && !/^(checkbox|radio|range|color|file|hidden)$/.test(type));
/** Keys that take the person to another place of the page. */
export const MOVES = /^(Home|End|Page|Arrow|Tab)/;

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Typed = { name: string; value: string; on: boolean | null };
/** What a person can type or tick. Never a password, a file or a hidden value. */
const fields = (f: HTMLFormElement): Field[] => ([...f.elements] as Field[]).filter((e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !!e.name && !/^(hidden|password|file|submit|button|image|reset)$/.test(e.type));
const ticks = (e: Field): e is HTMLInputElement => e.type === 'checkbox' || e.type === 'radio';
const typed = (f: HTMLFormElement): Typed[] => fields(f).map((e) => ({ name: e.name, value: e.value, on: ticks(e) ? e.checked : null }));
/** The record a form is about, from its hidden values (id, order_id, itemId): in a list every row has the same form, and a row that came in
 *  on top moves them all. Other hidden values (a one-time key, a way back) change with each load and say nothing about it. */
export const about = (hidden: Array<{ name: string; value: string }>): string => hidden.filter((h) => /(^|[_-])id$|[a-z]Id$/.test(h.name) && !h.name.startsWith('$')).map((h) => `${h.name}=${h.value}`).join('&');
/** Two forms of a page are the same one when they stand in the same place, have the same fields and are about the same record. */
const place = (f: HTMLFormElement) => `${[...document.forms].filter((x) => x.closest('main')).indexOf(f)} ${fields(f).map((e) => e.name).join()} ${about([...f.querySelectorAll<HTMLInputElement>('input[type=hidden]')])}`;

/** Puts back what was typed, as if it were typed again, so a form that keeps its values in React knows them too. */
function putBack(f: HTMLFormElement, was: Typed[]): void {
  fields(f).forEach((e, i) => {
    const w = was[i];
    if (!w || w.name !== e.name) return;
    if (ticks(e)) { if (w.on !== null && e.checked !== w.on) e.click(); return; }
    if (e.value === w.value) return;
    const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(e, w.value);
    e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

/** Words the page says about what was done. A list's own count ("12 in this list") changes with every row and is no answer. */
export const SAID = 'main [role=alert], main [role=status]:not(.lt__n)';
const said = () => [...document.querySelectorAll<HTMLElement>(SAID)].filter((e) => e.innerText.trim() && e.getClientRects().length > 0 && getComputedStyle(e).position !== 'fixed');

/** Keeps the page where it is after a form was sent. A refusal or an answer written in the page itself is shown as before: the page goes to it.
 *  After a refusal the form also gets back what the person typed: kept in memory for ten seconds, never stored. */
export function KeepPlace(): null {
  useEffect(() => {
    let sent: Sent | null = null, before = '', watch = 0, back = 0, putting = false, seen: MutationObserver | null = null;
    const stop = () => { window.clearInterval(watch); seen?.disconnect(); seen = null; };
    const refusals = () => said().filter((e) => e.getAttribute('role') === 'alert').map((e) => e.innerText.trim()).join('\n');
    const restoreAfterRefusal = (f: HTMLFormElement) => {
      const key = place(f), was = typed(f), path = location.pathname, no = refusals(), until = Date.now() + 10_000;
      stop();
      if (!f.closest('main') || !was.length) return;
      const look = () => {
        if (Date.now() > until || location.pathname !== path) { stop(); return; }
        const now = refusals(), all = [...document.forms].filter((x) => x.closest('main')), bare = (x: HTMLFormElement) => place(x).replace(/^\S+ /, '');
        const twin = all.find((x) => place(x) === key) ?? all.find((x) => bare(x) === key.replace(/^\S+ /, ''));
        // a new refusal, or the same one again: said by the page's address, or still standing in this form itself
        if (!now || (now === no && !pageRefuses(location.search) && !said().some((e) => e.getAttribute('role') === 'alert' && twin?.contains(e)))) return;
        if (!twin || JSON.stringify(typed(twin)) === JSON.stringify(was)) return;   // nothing was lost (yet)
        stop(); putting = true; putBack(twin, was); putting = false;
        // the same words again and the address did not change, so nothing moved: take the person to them
        if (now === no) sent = null, said().find((e) => e.getAttribute('role') === 'alert')?.scrollIntoView({ block: 'center', behavior: 'instant' });
      };
      // in the same moment the refusal is drawn: even a tenth of a second later the person may have the field marked to type over it, and both would stand in it
      seen = new MutationObserver(look); seen.observe(document.body, { childList: true, subtree: true, characterData: true });
      watch = window.setInterval(look, 80);   // the same refusal once more changes nothing to observe
    };
    const words = () => said().map((e) => e.innerText.trim()).join('\n');
    const onSubmit = (e: Event) => {
      const f = e.target;
      // a search form goes to a new list and starts at its top; an action form has the method post, or React's own javascript: address
      if (!(f instanceof HTMLFormElement) || (f.method !== 'post' && !/^javascript:/i.test(f.getAttribute('action') ?? ''))) { sent = null; return; }
      restoreAfterRefusal(f);
      if (window.scrollY < 1) { sent = null; return; }
      sent = { path: location.pathname, y: window.scrollY, at: Date.now() }; before = words(); back = 0;
    };
    // The jump and this answer to it fall in one frame, so nothing is seen to move.
    const onScroll = () => {
      if (!sent) return;
      const news = words();
      if (back && Date.now() - back > 400) { sent = null; back = 0; return; } // put back once: any later move is the person's own (a tap on the clock of an iPhone)
      if (keepsPlace(sent, { path: location.pathname, y: window.scrollY, at: Date.now(), news: !!news && news !== before })) window.scrollTo({ top: sent.y, behavior: 'instant' }), back ||= Date.now();
      else if (location.pathname !== sent.path || (news && news !== before)) sent = null;
    };
    // the person moves the page themselves; a tap on the next row does not count, so quick ticks keep their place too
    const own = (e: Event) => { if (!(e instanceof KeyboardEvent) || MOVES.test(e.key)) sent = null; };
    const typing = (e: Event) => {
      if (putting) return;
      stop(); // what they type, speak or let the browser fill in now is newer
      const el = e.target;
      if (el instanceof HTMLElement && movesOn(el.tagName, (el as HTMLInputElement).type)) sent = null; // and the page no longer pulls them back to the button they pressed before
    };
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', typing, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    for (const t of ['wheel', 'touchmove', 'keydown'] as const) window.addEventListener(t, own, { passive: true, capture: true });
    return () => {
      stop();
      document.removeEventListener('input', typing, true); document.removeEventListener('submit', onSubmit); window.removeEventListener('scroll', onScroll);
      for (const t of ['wheel', 'touchmove', 'keydown'] as const) window.removeEventListener(t, own, { capture: true });
    };
  }, []);
  return null;
}
