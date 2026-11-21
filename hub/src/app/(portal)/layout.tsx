import Link from 'next/link';
import type { ReactNode } from 'react';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { signOutAction } from '@/app/sign-in/actions';
import { Nav } from '@/components/Nav';
import { CallPopup } from '@/components/CallPopup';
import { PortalPhone } from '@/components/PortalPhone';

export interface Me { is_owner: boolean; unseen_alerts: number; businesses: Array<{ slug: string; name: string; role: string; is_admin: boolean; money: boolean; public_url: string; status: string }> }

// Every portal page: signed in with the second factor; the nav shows what this person may open; the incoming-call
// pop-up and the browser phone (0011) sit on every page (the shared line, 0007).
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const s = await requireStaff();
  const me = await call<Me>('portal_me', s.staff_id);
  const money = me.businesses.some((b) => b.money);
  const admin = me.is_owner || me.businesses.some((b) => b.is_admin);
  const items: Array<[string, string]> = [
    ['/today', 'Today'], ['/todos', 'To-dos'], ['/phone', 'Phone'], ['/leads', 'Leads'], ['/orders', 'Orders'], ['/activity', 'Activity'],
    ...(money ? [['/money', 'Money'] as [string, string]] : []), ['/people', 'People'], ['/preferences', 'Notifications'], ['/welcome', 'Welcome'],
    ...(admin ? [['/hiring', 'Hiring'] as [string, string]] : []),
    ...(me.is_owner ? [['/staff', 'Staff'], ['/businesses', 'Businesses'], ['/cards', 'Cards'], ['/audit', 'Audit']] as Array<[string, string]> : [])
  ];
  return (
    <>
      <header className="h-top">
        <div className="h-top__in">
          <Link className="h-brand" href="/today">Almash</Link>
          <Nav items={items} />
          <Link className="h-bell" href="/alerts" aria-label={`Alerts, ${me.unseen_alerts} unseen`}>Alerts{me.unseen_alerts > 0 && <b>{me.unseen_alerts}</b>}</Link>
          <form action={signOutAction}><button className="btn btn--ghost btn--sm" type="submit" title={s.email}>Sign out</button></form>
        </div>
      </header>
      <main className="h-main">{children}</main>
      <CallPopup />
      <PortalPhone />
    </>
  );
}
