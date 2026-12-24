'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { findPages, type NavGroup, type NavItem } from '@/lib/ui/nav';

// The portal nav: the five pages used all day (a row on a desktop, a bar at the bottom of a phone) and one menu with every
// page in groups. The menu is also the finder: Ctrl or Cmd K opens it, typing narrows the pages, and the last line
// searches every business for the words. Counts come with the page and are refreshed every 30 seconds while the tab is
// visible, and at once after a decision (the "hub:badges" event); the installed app shows them on its icon.
export type Counts = Record<string, number>;
type BadgeNav = Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

export function Nav({ groups, main, counts: first = {}, foot }: { groups: NavGroup[]; main: string[]; counts?: Counts; foot?: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [counts, setCounts] = useState<Counts>(first);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const dlg = useRef<HTMLDialogElement>(null);
  const firstKey = JSON.stringify(first);
  useEffect(() => setCounts(JSON.parse(firstKey) as Counts), [firstKey]);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const r = await fetch('/api/badges', { cache: 'no-store' }); if (r.ok && !stop) setCounts(await r.json()); } catch { /* the next poll tries again */ }
    };
    const t = setInterval(load, 30_000);
    window.addEventListener('hub:badges', load);
    document.addEventListener('visibilitychange', load);
    return () => { stop = true; clearInterval(t); window.removeEventListener('hub:badges', load); document.removeEventListener('visibilitychange', load); };
  }, []);
  const waiting = (counts.approvals ?? 0) + (counts.unseen_alerts ?? 0);
  useEffect(() => {
    const n = navigator as BadgeNav;
    (waiting ? n.setAppBadge?.(waiting) : n.clearAppBadge?.())?.catch(() => undefined);
  }, [waiting]);

  const open = () => { setQ(''); setAt(0); if (!dlg.current?.open) dlg.current?.showModal(); };
  const close = () => dlg.current?.close();
  useEffect(() => close(), [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, dialog');
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '?' && !typing)) { e.preventDefault(); if (dlg.current?.open) close(); else if (!document.querySelector('dialog[open]')) open(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const here = (href: string) => (path === href || path.startsWith(`${href}/`) ? 'page' as const : undefined);
  const all = groups.flatMap((g) => g.items);
  const mains = main.map((h) => all.find((i) => i.href === h)).filter((x): x is NavItem => !!x);
  const count = (i: NavItem) => { const n = i.count ? counts[i.count] ?? 0 : 0; return n > 0 && <span className="h-count">{n > 99 ? '99+' : n}<span className="vh"> waiting</span></span>; };
  const link = (i: NavItem) => <Link key={i.href} href={i.href} prefetch={false} aria-current={here(i.href)} onClick={close}>{i.text}{count(i)}</Link>;
  const words = q.trim();
  const found = words ? [...findPages(all, words), ...(words.length >= 2 ? [{ href: `/search?q=${encodeURIComponent(words)}`, text: `Search every business for "${words}"` }] : [])] : [];
  const go = (href: string) => { close(); router.push(href); };

  return (
    <>
      <nav className="h-nav" aria-label="Main pages">
        {mains.map(link)}
        <button type="button" onClick={open} aria-haspopup="dialog" data-testid="nav-menu"><span className="h-nav__all">All pages</span><span className="h-nav__menu">Menu</span><kbd aria-hidden="true">Ctrl K</kbd></button>
      </nav>
      <dialog ref={dlg} className="h-menu" aria-labelledby="h-menu-t" onClick={(e) => { if (e.target === dlg.current) close(); }}>
        <div className="h-menu__head"><h2 id="h-menu-t">All pages</h2><button type="button" className="btn btn--ghost btn--sm" onClick={close}>Close</button></div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); const x = found[Math.min(at, found.length - 1)]; if (x) go(x.href); }}>
          <label className="vh" htmlFor="h-menu-q">Find a page or a person</label>
          <input id="h-menu-q" className="input" type="search" autoComplete="off" placeholder="Find a page, a customer, an order" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => Math.min(n + 1, found.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => Math.max(n - 1, 0)); } }} />
        </form>
        {words ? (
          <ul className="h-menu__found">{found.map((x, i) => <li key={x.href}><Link href={x.href} prefetch={false} className={i === at ? 'is-at' : undefined} onClick={close}>{x.text}</Link></li>)}
            {!found.length && <li className="muted small">No page has that name.</li>}</ul>
        ) : (
          <div className="h-menu__groups">{groups.map((g) => <section key={g.title} aria-label={g.title}><h3>{g.title}</h3>{g.items.map(link)}</section>)}</div>
        )}
        <p className="h-menu__keys small muted">Ctrl K or ? opens this from any page. In the Inbox: j and k move, a approves, d declines, x selects, o opens.</p>
        {foot && <div className="h-menu__foot">{foot}</div>}
      </dialog>
    </>
  );
}

/** Says so when the phone lost its connection: what is on the page is from the last load. */
export function Offline() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const f = () => setOff(!navigator.onLine);
    f(); window.addEventListener('online', f); window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  return off ? <p className="h-offline" role="status">You are offline. This page is from the last time it loaded, and buttons will not work until you are back.</p> : null;
}
