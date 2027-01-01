'use client';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { atEnd, markSeen, mustWait, prettyDate, type ReleaseNote } from './notes.ts';

// The menu link and the pop-up (from the reference build's whats-new, brand-neutral). The pop-up is a native modal dialog:
// the page behind is inert, Tab stays inside and focus returns. With autoOpen it opens by itself and stays until the person
// has scrolled to the end: before that the button is off and Esc, the back gesture and the backdrop do nothing (REQ-127).
// `onSeen(release)` runs for every note shown when the person dismisses it, so a page left before that shows it again.
// `onSeenAll(releases)` replaces those calls with one: queued server actions are lost when the person opens another page.
// The link opens it again at any time, with nothing to scroll first.
// On a page where something is under way (mustWait, and the business's own `waitOn` pages) it does not open by itself, and one that
// is open leaves without counting as seen: it comes back on the next page (REQ-112).
export function WhatsNew({ release, date, summary, items, older = [], autoOpen: unseen, waitOn, onSeen, onSeenAll, className = 'aknew-link', okClass = 'aknew__ok' }: ReleaseNote & {
  older?: ReleaseNote[]; autoOpen: boolean; waitOn?: readonly string[];
  onSeen: (release: string) => void | Promise<unknown>; onSeenAll?: (releases: string[]) => void | Promise<unknown>; className?: string; okClass?: string;
}) {
  const autoOpen = !mustWait(usePathname() ?? '/', waitOn) && unseen;
  const own = useRef(false);
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = useId(), hint = useId();
  const notes: ReleaseNote[] = [{ release, date, summary, items }, ...older];
  const key = notes.map((n) => n.release).join(' ');
  // which set of notes was read to the end, and which was dismissed
  const [read, setRead] = useState('');
  const [done, setDone] = useState('');
  const locked = autoOpen && done !== key && read !== key;
  const measure = () => { if (body.current && atEnd(body.current)) setRead(key); };
  const open = () => { const d = ref.current; if (d && !d.open) { d.showModal(); heading.current?.focus(); measure(); } };
  const close = () => { if (!locked) ref.current?.close(); };
  // a browser may close a dialog without asking (a second Esc, the back gesture): open it again until the end was reached
  const closed = () => {
    if (locked) { open(); return; }
    if (!autoOpen || done === key) return;
    setDone(key);
    markSeen(notes.map((n) => n.release), onSeen, onSeenAll);
  };
  useEffect(() => {
    if (autoOpen) { open(); own.current = true; } else if (own.current) { own.current = false; ref.current?.close(); }
    // the window or the text size may change so that everything fits
    const ro = new ResizeObserver(measure);
    if (body.current) ro.observe(body.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, key]);
  return (
    <>
      <button type="button" className={className} onClick={open} data-testid="whats-new-link">What&apos;s new</button>
      <dialog ref={ref} className="aknew" aria-labelledby={title} data-testid="whats-new" data-release={release}
        onKeyDown={(e) => { if (e.key === 'Escape' && locked) e.preventDefault(); }} onCancel={(e) => { if (locked) e.preventDefault(); }}
        onClose={closed} onClick={(e) => { if (e.target === ref.current) close(); }}>
        <div className="aknew__card">
          <div ref={body} className="aknew__body" onScroll={measure} tabIndex={0} role="region" aria-labelledby={title} data-testid="whats-new-body">
            <h2 ref={heading} id={title} className="aknew__title" tabIndex={-1}>What&apos;s new</h2>
            {notes.map((n) => (
              <Fragment key={n.release}>
                <p className="aknew__kicker">{prettyDate(n.date)}</p>
                <p className="aknew__summary">{n.summary}</p>
                <ul className="aknew__list">{n.items.map((t, i) => <li key={i}>{t}</li>)}</ul>
              </Fragment>))}
          </div>
          <div className="aknew__actions">
            {locked && <p id={hint} className="aknew__hint">Scroll to the end to continue.</p>}
            <button type="button" className={okClass} onClick={close} disabled={locked} aria-describedby={locked ? hint : undefined} data-testid="whats-new-dismiss">Got it</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
