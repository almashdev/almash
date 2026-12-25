'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

// The staff bar's pages: the ones used all day stand in the bar on a computer; the menu holds every page in groups, the
// person's name and Sign out. On a phone only the menu shows. Admin-only pages carry `true`.
type Item = [href: string, text: string, adminOnly?: boolean];
const MAIN: Item[] = [['/staff', 'Today'], ['/staff/enquiries', 'Enquiries'], ['/staff/visitors', 'Visitors'], ['/staff/chat', 'Live chat'], ['/staff/outbox', 'Emails']];
const GROUPS: Array<[string, Item[]]> = [
  ['Every day', MAIN],
  ['The site', [['/staff/careers', 'Careers'], ['/staff/seo', 'SEO'], ['/staff/health', 'Health'], ['/staff/settings', 'Settings', true], ['/staff/deck', 'Investor deck', true]]],
  ['Learn and report', [['/staff/guide', 'Guide'], ['/staff/academy', 'Academy'], ['/staff/academy-setup', 'Academy setup', true], ['/staff/bug-reports', 'Bug reports']]]
];

export function StaffNav({ admin, name }: { admin: boolean; name: string }) {
  const path = usePathname();
  const dlg = useRef<HTMLDialogElement>(null);
  const close = () => dlg.current?.close();
  useEffect(() => close(), [path]);
  const here = (href: string) => (path === href || (href !== '/staff' && path.startsWith(`${href}/`)) ? 'page' as const : undefined);
  const links = (items: Item[]) => items.filter(([, , adminOnly]) => !adminOnly || admin)
    .map(([href, text]) => <Link key={href} href={href} prefetch={false} aria-current={here(href)} onClick={close}>{text}</Link>);
  return (
    <>
      <nav className="portal-nav" aria-label="Main pages">{links(MAIN)}</nav>
      <button type="button" className="portal-menu-btn" aria-haspopup="dialog" onClick={() => dlg.current?.showModal()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>Menu
      </button>
      <dialog ref={dlg} className="portal-menu" aria-labelledby="portal-menu-t" onClick={(e) => { if (e.target === dlg.current) close(); }}>
        <div className="portal-menu__head"><h2 id="portal-menu-t">All pages</h2><button type="button" className="btn-s btn-s--quiet" onClick={close}>Close</button></div>
        <nav className="portal-menu__groups" aria-label="All pages">{GROUPS.map(([title, items]) => <section key={title} aria-label={title}><h3>{title}</h3>{links(items)}</section>)}</nav>
        <div className="portal-menu__foot"><span className="note">Signed in as {name}</span>
          <form action="/sso/logout" method="post"><button className="btn-s btn-s--quiet" type="submit">Sign out</button></form></div>
      </dialog>
    </>
  );
}
