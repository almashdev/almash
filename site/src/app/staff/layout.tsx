import Link from 'next/link';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { gateAllows } from '@kit/learn/index.ts';
import { learn, LEARN } from '@/features/learn/server';
import { requireStaff, tryDoor } from '@/server/session';
import '@kit/search/search.css';
import { SiteSearch } from '@kit/search/SiteSearch.tsx';
import { GROUPS } from '@/features/search/items';
import { StaffHelp } from '@/features/guide-me/StaffHelp';

export const metadata = { title: 'Almash staff', robots: { index: false, follow: false } };

// The staff portal of almash.ca. Sign-in is the hub's; this layout refuses anyone without a live session. Admin-only
// pages are marked in the menu and refused by the database for everyone else.
<<<<<<< HEAD
const NAV: Array<[string, string, boolean?]> = [['/staff', 'Today'], ['/staff/enquiries', 'Enquiries'], ['/staff/visitors', 'Visitors'], ['/staff/careers', 'Careers'], ['/staff/outbox', 'Emails'], ['/staff/seo', 'SEO'], ['/staff/health', 'Health'], ['/staff/guide', 'Guide'], ['/staff/academy', 'Academy'], ['/staff/bug-reports', 'Bug reports'], ['/staff/settings', 'Settings', true], ['/staff/academy-setup', 'Academy setup', true], ['/staff/deck', 'Investor deck', true]];
=======
const NAV: Array<[string, string, boolean?]> = [['/staff', 'Today'], ['/staff/enquiries', 'Enquiries'], ['/staff/visitors', 'Visitors'], ['/staff/chat', 'Live chat'], ['/staff/careers', 'Careers'], ['/staff/outbox', 'Emails'], ['/staff/health', 'Health'], ['/staff/guide', 'Guide'], ['/staff/academy', 'Academy'], ['/staff/bug-reports', 'Bug reports'], ['/staff/settings', 'Settings', true], ['/staff/academy-setup', 'Academy setup', true], ['/staff/deck', 'Investor deck', true]];
>>>>>>> origin/main
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const s = await requireStaff();
  const who = await tryDoor<{ name: string; role: string; owner: boolean }>(s, 'staff_read', 'whoami');
  if (!who.ok) redirect('/sso-refused?why=unknown_role');   // switched off here since the session began
  const me = who.data;
  const admin = me.owner || me.role === 'admin';
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  const path = (await headers()).get('x-path') ?? '/staff';
  if (!admin && !gateAllows(path, LEARN) && (await learn.gate(s.session.staff_id).catch(() => null))?.blocked) redirect(LEARN.academy);
  return (
    <div className="portal">
      <header className="portal-head">
        <div className="wrap">
          <strong>Almash site</strong>
          <nav className="portal-nav" aria-label="Staff">
            {NAV.filter(([, , adminOnly]) => !adminOnly || admin).map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
          <SiteSearch brand="Almash" groups={GROUPS} placeholder="A page, a company or a job" />
          <StaffHelp admin={admin} />
          <span className="note" style={{ color: '#fff' }}>{me.name}</span>
          <form action="/sso/logout" method="post"><button className="btn-s btn-s--quiet" type="submit">Sign out</button></form>
        </div>
      </header>
      <main className="portal-main" id="main">
        {s.grace ? <p className="msg">The sign-in service is not answering. You can keep working for up to 30 minutes.</p> : null}
        {children}
      </main>
    </div>
  );
}
