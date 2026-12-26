'use client';
import { useEffect } from 'react';

// REQ-135. A form whose action answers with a redirect to its own page throws the person to the top of it: the framework scrolls up after
// every redirect. In a list (tick a line, answer a row) they lose their place at every press. Mount <KeepPlace /> once in a portal layout.

type Sent = { path: string; y: number; at: number };

/** Does the page go back to where the person was? Only on the page they sent from, within ten seconds, when it moved up by itself. */
export function keepsPlace(sent: Sent | null, now: { path: string; y: number; at: number; news: boolean }): boolean {
  return !!sent && now.path === sent.path && now.at - sent.at < 10_000 && now.y < sent.y && !now.news;
}

const said = () => [...document.querySelectorAll<HTMLElement>('main [role=alert], main [role=status]')].filter((e) => e.innerText.trim() && e.getClientRects().length > 0 && getComputedStyle(e).position !== 'fixed');

/** Keeps the page where it is after a form was sent. A refusal or an answer written in the page itself is shown as before: the page goes to it. */
export function KeepPlace(): null {
  useEffect(() => {
    let sent: Sent | null = null, before = '';
    const words = () => said().map((e) => e.innerText.trim()).join('\n');
    const onSubmit = (e: Event) => {
      const f = e.target;
      // a search form goes to a new list and starts at its top; an action form has the method post, or React's own javascript: address
      if (!(f instanceof HTMLFormElement) || (f.method !== 'post' && !/^javascript:/i.test(f.getAttribute('action') ?? '')) || window.scrollY < 1) { sent = null; return; }
      sent = { path: location.pathname, y: window.scrollY, at: Date.now() }; before = words();
    };
    // The jump and this answer to it fall in one frame, so nothing is seen to move.
    const onScroll = () => {
      if (!sent) return;
      const news = words();
      if (keepsPlace(sent, { path: location.pathname, y: window.scrollY, at: Date.now(), news: !!news && news !== before })) window.scrollTo({ top: sent.y, behavior: 'instant' });
      else if (location.pathname !== sent.path || (news && news !== before)) sent = null;
    };
    // the person moves the page themselves; a tap on the next row does not count, so quick ticks keep their place too
    const own = (e: Event) => { if (!(e instanceof KeyboardEvent) || /^(Home|End|Page|Arrow)/.test(e.key)) sent = null; };
    document.addEventListener('submit', onSubmit);
    window.addEventListener('scroll', onScroll, { passive: true });
    for (const t of ['wheel', 'touchmove', 'keydown'] as const) window.addEventListener(t, own, { passive: true, capture: true });
    return () => {
      document.removeEventListener('submit', onSubmit); window.removeEventListener('scroll', onScroll);
      for (const t of ['wheel', 'touchmove', 'keydown'] as const) window.removeEventListener(t, own, { capture: true });
    };
  }, []);
  return null;
}
