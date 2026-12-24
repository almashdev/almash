import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveList } from '@/lib/server/live';
import { LiveStatus } from '@/components/LiveParts';
import { LiveRefresh } from '@/components/LiveRefresh';
import { SavedViews } from '@/components/SavedViews';
import { Badge, Biz, Filters, PageHead, Table, cents, label, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Orders and bookings' };
type Order = { id: string; kind: string; number: string; status: string; status_group: string; placed_at: string; starts_at: string | null; customer_name: string | null;
  total_cents: number; balance_cents: number; currency: string; url: string };
type Row = Order & { business: string; business_name: string };

// Orders and bookings (6.6): read only, each row opens in the business's own portal (D7).
export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/orders');
  const me = await call<Me>('portal_me', s.staff_id);
  const biz = me.businesses.filter((b) => !sp.business || b.slug === sp.business);
  const parts = await liveList<Order>(s.sid, s.staff_id, biz, `/orders?limit=200${sp.status ? `&status=${encodeURIComponent(sp.status)}` : ''}`);
  const rows: Row[] = parts.flatMap((p) => p.rows.map((r) => ({ ...r, business: p.business, business_name: p.name })))
    .filter((r) => !sp.group || r.status_group === sp.group);
  const cols: Array<Col<Row>> = [
    { key: 'number', label: 'Number', className: 'h-cardtitle', render: (r) => <a href={r.url} target="_blank" rel="noreferrer">{r.number}</a> },
    { key: 'business_name', label: 'Brand', render: (r) => <Biz slug={r.business} name={r.business_name} /> },
    { key: 'kind', label: 'Kind', render: (r) => label(r.kind) },
    { key: 'status', label: 'Status', render: (r) => <Badge s={r.status_group}>{label(r.status)}</Badge> },
    { key: 'customer_name', label: 'Customer' },
    { key: 'placed_at', label: 'Placed', render: (r) => when(r.placed_at) },
    { key: 'total_cents', label: 'Total', num: true, render: (r) => cents(r.total_cents, r.currency) },
    { key: 'balance_cents', label: 'Balance', num: true, render: (r) => cents(r.balance_cents, r.currency) }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="Orders and bookings" purpose="Each business's main work item. Changes happen in the business's own portal." />
      <SavedViews staff={s.staff_id} path="/orders" sp={sp} />
      <Filters base="/orders" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All brands'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <Filters base="/orders" name="group" value={sp.group ?? ''} sp={sp} options={[['', 'Any'], ['new', 'New'], ['active', 'Active'], ['waiting', 'Waiting'], ['done', 'Done'], ['cancelled', 'Cancelled']]} />
      <LiveStatus parts={parts} />
      <Table cols={cols} rows={rows} rowKey={(r) => `${r.business}:${r.id}`} defaultSort="newest" empty="No orders here. Change the filters, or wait: new ones arrive by themselves." testId="orders" />
    </>
  );
}
