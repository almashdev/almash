import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Badge, Filters, PageHead, Table, when, type Col } from '@/components/ui';

export const metadata = { title: 'Alerts' };
type Alert = { business: string; business_name: string; id: string; severity: string; title: string; detail: string | null; url: string; raised_at: string; cleared_at: string | null; seen: boolean };

export default async function Alerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/alerts');
  const open = sp.show !== 'cleared';
  const rows = await call<Alert[]>('portal_alerts', s.staff_id, open);
  const cols: Array<Col<Alert>> = [
    { key: 'severity', label: 'Level', render: (a) => <Badge s={a.severity} /> },
    { key: 'business_name', label: 'Business' },
    { key: 'title', label: 'Alert', render: (a) => <><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a>{!a.seen && <span className="h-chip">new</span>}{a.detail && <div className="small muted">{a.detail}</div>}</> },
    { key: 'raised_at', label: 'Raised', render: (a) => when(a.raised_at) },
    { key: 'cleared_at', label: 'Cleared', render: (a) => (a.cleared_at ? when(a.cleared_at) : '') }
  ];
  return (
    <>
      <PageHead title="Alerts" purpose="Problems raised by your businesses and by the hub itself (a business not updating, a failed backup).">
        {open && rows.some((a) => !a.seen) && <Act action="alerts.seen" label="Mark all seen" done="Marked." />}
      </PageHead>
      <Filters base="/alerts" name="show" value={sp.show ?? ''} sp={sp} options={[['', 'Open'], ['cleared', 'Cleared, last 7 days']]} />
      <Table cols={cols} rows={rows} rowKey={(a) => `${a.business}:${a.id}`} sort={false} empty="No alerts." testId="alerts" />
    </>
  );
}
