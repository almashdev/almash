import Link from 'next/link';
import type { ReactNode } from 'react';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { signOutAction } from '@/app/sign-in/actions';
import { Nav } from '@/components/Nav';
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
  const items: Array<[string, string, string?]> = [
    ['/today', 'Today'], ['/inbox', 'Inbox', 'approvals'], ['/unanswered', 'Unanswered'], ['/search', 'Search'], ['/todos', 'To-dos', 'mine'], ['/leads', 'Leads'], ['/visitors', 'Visitors'], ['/phone', 'Phone'], ['/orders', 'Orders'],
    ...(money ? [['/money', 'Earnings'] as [string, string]] : []), ['/people', 'Customers'], ...(growth ? [['/growth', 'Growth'] as [string, string]] : []), ['/reports', 'Reports'], ['/activity', 'Activity'], ['/whats-new', "What's new"],
    ...(admin ? [['/admin', 'Business admin'], ['/hiring', 'Hiring']] as Array<[string, string]> : []), ['/agents', 'Agents'],
    ['/meeting', 'Staff meeting'], ['/preferences', 'Notifications'], ['/welcome', 'Welcome'], ['/bug-reports', 'Bug reports'],
    ...(me.is_owner ? [['/staff', 'Staff'], ['/businesses', 'Businesses'], ['/cards', 'Cards'], ['/reply-channels', 'Reply channels'], ['/audit', 'Audit']] as Array<[string, string]> : [])
  ];
  return (
    <>
      <header className="h-top">
        <div className="h-top__in">
          <Link className="h-brand" href="/today">Almash</Link>
          <Nav items={items} counts={counts} />
          <HubHelp admin={admin} />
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
