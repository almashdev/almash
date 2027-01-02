import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { AlertLink } from '@/components/AlertLink';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Badge, Biz, Filters, PageHead, Table, when, type Col } from '@/components/ui';

export const metadata = { title: 'Alerts' };
type Alert = { business: string; business_name: string; id: string; severity: string; title: string; detail: string | null; url: string; raised_at: string; cleared_at: string | null; seen: boolean };

export default async function Alerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/alerts');
  const open = sp.show !== 'cleared';
  const all = await call<Alert[]>('portal_alerts', s.staff_id, open);
  // ?on=<id>: the alert an email or a phone alert is about comes first and marked, also when it has cleared since
  const on = sp.on ? all.find((a) => a.id === sp.on) ?? (await call<Alert[]>('portal_alerts', s.staff_id, !open)).find((a) => a.id === sp.on) : undefined;
  const rows = on ? [on, ...all.filter((a) => a !== on)] : all;
  const cols: Array<Col<Alert>> = [
    { key: 'title', label: 'Alert', className: 'h-cardtitle', render: (a) => <><AlertLink business={a.business} id={a.id} url={a.url} seen={a.seen || !open}>{a.title}</AlertLink> {a === on && <span className="h-chip">{a.cleared_at ? 'the one you opened, over now' : 'the one you opened'}</span>} {!a.seen && open && <span className="h-chip h-chip--amber">new</span>}{a.detail && <div className="small muted">{a.detail}</div>}</> },
    { key: 'severity', label: 'Level', render: (a) => <Badge s={a.severity} /> },
    { key: 'business_name', label: 'Business', render: (a) => <Biz slug={a.business} name={a.business_name} /> },
    { key: 'raised_at', label: 'Raised', render: (a) => when(a.raised_at) },
    { key: 'cleared_at', label: 'Cleared', render: (a) => (a.cleared_at ? when(a.cleared_at) : '') },
    { key: 'actions', label: '', render: (a) => (open && !a.seen ? <Act action="alerts.seen" payload={{ business: a.business, id: a.id }} label="Seen" /> : null) }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="Alerts" purpose="Problems raised by your businesses and by the hub itself (a business not updating, a failed backup).">
        {open && rows.some((a) => !a.seen) && <Act action="alerts.seen" label="Mark all seen" done="Marked." />}
      </PageHead>
      <Filters base="/alerts" name="show" value={sp.show ?? ''} sp={sp} options={[['', 'Open'], ['cleared', 'Cleared, last 7 days']]} />
      <Table cols={cols} rows={rows} rowKey={(a) => `${a.business}:${a.id}`} sort={false} empty={open ? 'No open alerts. Every business is quiet.' : 'Nothing was cleared in the last 7 days.'} testId="alerts" />
    </>
  );
}
