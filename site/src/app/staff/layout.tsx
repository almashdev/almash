import Link from 'next/link';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { requireStaff, tryDoor } from '@/server/session';

export const metadata = { title: 'Almash staff', robots: { index: false, follow: false } };

// The staff portal of almash.ca. Sign-in is the hub's; this layout refuses anyone without a live session. Admin-only
// pages are marked in the menu and refused by the database for everyone else.
const NAV: Array<[string, string, boolean?]> = [['/staff', 'Today'], ['/staff/enquiries', 'Enquiries'], ['/staff/visitors', 'Visitors'], ['/staff/careers', 'Careers'], ['/staff/outbox', 'Emails'], ['/staff/health', 'Health'], ['/staff/settings', 'Settings', true]];
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const s = await requireStaff();
  const who = await tryDoor<{ name: string; role: string; owner: boolean }>(s, 'staff_read', 'whoami');
  if (!who.ok) redirect('/sso-refused?why=unknown_role');   // switched off here since the session began
  const me = who.data;
  const admin = me.owner || me.role === 'admin';
  return (
    <div className="portal">
      <header className="portal-head">
        <div className="wrap">
          <strong>Almash site</strong>
          <nav className="portal-nav" aria-label="Staff">
            {NAV.filter(([, , adminOnly]) => !adminOnly || admin).map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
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
