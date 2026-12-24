import Link from 'next/link';
import type { ReactNode } from 'react';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { signOutAction } from '@/app/sign-in/actions';
import { Nav, Offline } from '@/components/Nav';
import { navGroups } from '@/lib/ui/nav';
import { CallPopup } from '@/components/CallPopup';
import { PortalPhone } from '@/components/PortalPhone';
import { HubHelp } from '@/components/HubHelp';

export interface Me { is_owner: boolean; unseen_alerts: number; businesses: Array<{ slug: string; name: string; role: string; is_admin: boolean; money: boolean; public_url: string; status: string }> }

// Every portal page: signed in with the second factor; the nav shows what this person may open; the incoming-call
// pop-up and the browser phone (0011) sit on every page (the shared line, 0007); Guide me and Report a bug (0016) in the header.
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const s = await requireStaff();
  const [me, counts, growth] = await Promise.all([call<Me>('portal_me', s.staff_id), call<Record<string, number>>('portal_badges', s.staff_id), call<boolean>('growth_can', s.staff_id)]);
  const money = me.businesses.some((b) => b.money);
  const admin = me.is_owner || me.businesses.some((b) => b.is_admin);
  const groups = navGroups({ owner: me.is_owner, admin, money, growth });
  // five pages in the row: what this person does all day (money for those who see it, else orders)
  const main = ['/today', '/inbox', '/todos', '/leads', money ? '/money' : '/orders'];
  const out = <form action={signOutAction} data-signout><button className="btn btn--ghost btn--sm" type="submit" title={s.email}>Sign out</button></form>;
  return (
    <>
      <header className="h-top">
        <div className="h-top__in">
          <Link className="h-brand" href="/today">Almash</Link>
          <Nav groups={groups} main={main} counts={counts} foot={out} />
          <HubHelp admin={admin} />
          <Link className="h-bell" href="/alerts" >Alerts{me.unseen_alerts > 0 && <b>{me.unseen_alerts}<span className="vh"> new</span></b>}</Link>
          <span className="h-top__out">{out}</span>
        </div>
      </header>
      <Offline />
      <main className="h-main">{children}</main>
      <CallPopup />
      <PortalPhone />
    </>
  );
}
