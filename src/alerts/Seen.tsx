'use client';
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

// A number goes away once the thing is opened (REQ-112, reference platform REQ-1372). `seen` is the brand's server action over
// app.alert_seen for the signed-in person (sql/alert-seen.sql.tmpl); it answers how many alerts became read, and the menu is read
// again when one did. A failure changes nothing on the page.
export type SeenAction = (ids: string[], path: string) => Promise<number>;

let settled: Promise<void> | undefined;
/** Once per visit: the first page is loaded and React has taken it over. Before that a refresh makes React draw the part it has not
 *  reached yet again, and a file the person already chose there is gone. */
const pageSettled = () => (settled ??= new Promise((done) => {
  const wait = () => setTimeout(() => ('requestIdleCallback' in window ? window.requestIdleCallback(() => done(), { timeout: 3000 }) : done()), 1000);
  if (document.readyState === 'complete') wait(); else window.addEventListener('load', wait, { once: true });
}));

/** In the portal's frame: the page a person has in front of them reads the alerts that point at it. `unread` is the menu's
 *  number: nothing is asked while it is 0, and an alert that arrives about the open page is read too. A tab in the background
 *  reads nothing until it is looked at. Needs a Suspense boundary around it. */
export function PageSeen({ seen, unread }: { seen: SeenAction; unread?: number }) {
  const router = useRouter(), path = usePathname(), query = useSearchParams().toString();
  // a server action passed from a server page is a new function at every refresh
  const act = useRef(seen);
  useEffect(() => { act.current = seen; });
  useEffect(() => {
    if (unread === 0) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', look);
      pageSettled().then(() => act.current([], query ? `${path}?${query}` : path)).then((n) => { if (n > 0) router.refresh(); }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', look);
    look();
    return () => document.removeEventListener('visibilitychange', look);
  }, [path, query, router, unread]);
  return null;
}

/** Around an AlertList: opening a card reads every alert in it, also when its page is outside the portal or opens in a new tab.
 *  `cards` is the order the list draws them in: groupPerson(items).map((g) => g.lines.map((l) => l.id)). */
export function OpenedSeen({ cards, seen, children }: { cards: string[][]; seen: SeenAction; children: ReactNode }) {
  const router = useRouter();
  const opened = (e: MouseEvent<HTMLDivElement>) => {
    const card = (e.target as HTMLElement).closest('a.akal-title')?.closest('li.is-unread');
    const ids = card?.parentElement && cards[Array.prototype.indexOf.call(card.parentElement.children, card)];
    if (ids) seen(ids, '').then((n) => { if (n > 0) router.refresh(); }).catch(() => undefined);
  };
  return <div onClickCapture={opened} onAuxClickCapture={opened}>{children}</div>;
}
