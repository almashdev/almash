import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveList } from '@/lib/server/live';
import { Act } from '@/components/Act';
import { LiveStatus } from '@/components/LiveParts';
import { Badge, Filters, PageHead, Table, cents, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Leads' };
type Lead = { id: string; created_at: string; status: string; source: string; name: string; has_email: boolean; has_phone: boolean; assignee_staff_id: string | null;
  last_contact_at: string | null; next_step: string | null; value_cents: number | null; currency: string | null; url: string };
type Row = Lead & { business: string; business_name: string };

// Leads (6.6): a live read from each business (30-second cache), split by brand; Assign and Note go to the business.
export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/leads');
  const me = await call<Me>('portal_me', s.staff_id);
  const biz = me.businesses.filter((b) => !sp.business || b.slug === sp.business);
  const q = new URLSearchParams(Object.entries({ status: sp.status, q: sp.q }).filter(([, v]) => v) as Array<[string, string]>).toString();
  const parts = await liveList<Lead>(s.sid, s.staff_id, biz, `/leads${q ? `?${q}` : ''}`);
  const rows: Row[] = parts.flatMap((p) => p.rows.map((r) => ({ ...r, business: p.business, business_name: p.name })));
  const cols: Array<Col<Row>> = [
    { key: 'business_name', label: 'Brand' },
    { key: 'name', label: 'Lead', render: (r) => <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> },
    { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> },
    { key: 'source', label: 'Source' },
    { key: 'created_at', label: 'Came in', render: (r) => when(r.created_at) },
    { key: 'last_contact_at', label: 'Last contact', render: (r) => when(r.last_contact_at) },
    { key: 'value_cents', label: 'Value', num: true, render: (r) => cents(r.value_cents, r.currency ?? 'CAD') },
    { key: 'actions', label: '', render: (r) => (
      <span className="row">
        <Act action="lead.assign" payload={{ business: r.business, id: r.id, staff_id: s.staff_id }} label="Take it" done="Assigned to you." />
        <Act action="lead.note" payload={{ business: r.business, id: r.id }} label="Note" fields={[{ name: 'text', label: 'Note', type: 'textarea', required: true }]} done="Noted." />
      </span>) }
  ];
  return (
    <>
      <PageHead title="Leads" purpose="Live from each business, refreshed at most every 30 seconds." />
      <Filters base="/leads" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All brands'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <LiveStatus parts={parts} />
      <Table cols={cols} rows={rows} rowKey={(r) => `${r.business}:${r.id}`} defaultSort="newest" empty="No leads." testId="leads" />
    </>
  );
}
