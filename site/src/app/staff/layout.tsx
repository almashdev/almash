import { Suspense, type ReactNode } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { gateAllows } from '@kit/learn/index.ts';
import { learn, LEARN } from '@/features/learn/server';
import { requireStaff, tryDoor } from '@/server/session';
import '@kit/search/search.css';
import { SiteSearch } from '@kit/search/SiteSearch.tsx';
import { GROUPS } from '@/features/search/items';
import { StaffNav } from '@/components/StaffNav';
import { KeepPlace } from '@kit/ui/keep-place.ts';
import { SaidOnce } from '@kit/ui/said.tsx';
import '@kit/ui/pill.css';
import { StaffHelp } from '@/features/guide-me/StaffHelp';

export const metadata = { title: 'Almash staff', robots: { index: false, follow: false } };

// The staff portal of almash.ca. Sign-in is the hub's; this layout refuses anyone without a live session. Admin-only
// pages are marked in the menu (components/StaffNav) and refused by the database for everyone else.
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
          <strong className="portal-brand">Almash site</strong>
          <StaffNav admin={admin} name={me.name} />
          <SiteSearch brand="Almash" groups={GROUPS} placeholder="A page, a company or a job" />
          <StaffHelp admin={admin} />
        </div>
      </header>
      <main className="portal-main" id="main">
        {s.grace ? <p className="msg">The sign-in service is not answering. You can keep working for up to 30 minutes.</p> : null}
        {children}
        <Suspense fallback={null}><SaidOnce text="Saved." params={['ok']} /></Suspense>
        <KeepPlace />
      </main>
    </div>
  );
}
