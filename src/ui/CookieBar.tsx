'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cookieMode, cookieSeconds, SCROLL_CLOSE_PX } from './cookie-bar-logic.ts';

export type CookieChoice = 'all' | 'essential';
export interface CookieBarProps {
  /** One short sentence. */
  text: ReactNode;
  /** Has the visitor already chosen? Read from the brand's own storage. */
  decided: () => boolean;
  /** Store the choice. `implied` is true when a notice region counted the visit as consent the moment the bar showed. */
  onChoice: (choice: CookieChoice, implied: boolean) => void;
  privacyHref?: string;
  okLabel?: string;
  essentialLabel?: string;
  /** Where the visitor is (for example CA-ON) when known, and the regions that get a notice instead of a question. */
  region?: string | null;
  noticeRegions?: readonly string[];
  noticeSeconds?: number;
  /** A window event that opens the bar again (the footer's cookie settings link). */
  reopenEvent?: string;
  /** Paths where the bar never shows (portals). */
  hideOn?: RegExp;
}

/**
 * The one cookie bar for every Almash brand (REQ-096, owner Dec 7: "OK is easier to click than opt-out, it stays open too
 * long, it is too big"). A compact bar at the foot, OK as the main button and "needed only" as a small link, both always
 * visible. It never lingers: a notice region closes it on scroll, on a new page or after a few seconds (consent was
 * recorded when it showed); an ask-first region shrinks it to a small "Cookies" chip after 8 seconds, with no consent assumed.
 */
export function CookieBar(p: CookieBarProps) {
  const [shown, setShown] = useState(false);
  const [chip, setChip] = useState(false);
  const notice = useRef(false);
  const path = usePathname() ?? '/';
  const first = useRef(path);
  const hidden = p.hideOn?.test(path) ?? false;
  const mode = cookieMode(p.region, p.noticeRegions);

  useEffect(() => {
    if (!p.decided()) {
      if (mode === 'notice') { notice.current = true; p.onChoice('all', true); }
      setShown(true);
    }
    const reopen = () => { notice.current = false; setChip(false); setShown(true); };
    if (p.reopenEvent) window.addEventListener(p.reopenEvent, reopen);
    return () => { if (p.reopenEvent) window.removeEventListener(p.reopenEvent, reopen); };
    // the first look only: a later change of wording or region does not ask again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leave = () => { setShown(false); if (!notice.current) setChip(true); };
  useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(leave, cookieSeconds(notice.current ? 'notice' : 'ask', p.noticeSeconds) * 1000);
    const y0 = window.scrollY;
    const onScroll = () => { if (notice.current && Math.abs(window.scrollY - y0) > SCROLL_CLOSE_PX) leave(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.clearTimeout(t); window.removeEventListener('scroll', onScroll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  useEffect(() => { if (path !== first.current) { first.current = path; if (shown) leave(); } }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (hidden) return null;
  const choose = (c: CookieChoice) => { notice.current = false; p.onChoice(c, false); setShown(false); setChip(false); };
  // in a notice region OK only closes the bar: consent was recorded when it showed
  const ok = () => { if (notice.current) { setShown(false); } else choose('all'); };

  if (chip && !shown) return <button type="button" className="ckbar-chip" aria-label="Cookie choices" onClick={() => { setChip(false); setShown(true); }} data-testid="cookie-chip">Cookie choices</button>;
  if (!shown) return null;
  return (
    <section className="ckbar" role="region" aria-label="Cookie notice" data-testid="cookie-bar">
      <p className="ckbar__text">{p.text} <Link href={p.privacyHref ?? '/privacy'} prefetch={false} className="ckbar__link">Privacy</Link></p>
      <span className="ckbar__btns">
        <button type="button" className="ckbar__ok" onClick={ok} data-testid="cookie-ok">{p.okLabel ?? 'OK'}</button>
        <button type="button" className="ckbar__quiet" onClick={() => choose('essential')} data-testid="cookie-essential">{p.essentialLabel ?? 'Needed only'}</button>
      </span>
    </section>
  );
}
