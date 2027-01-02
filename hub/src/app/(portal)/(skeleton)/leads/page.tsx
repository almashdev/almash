import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveList } from '@/lib/server/live';
import { Act } from '@/components/Act';
import { LiveStatus } from '@/components/LiveParts';
import { LiveRefresh } from '@/components/LiveRefresh';
import { SavedViews } from '@/components/SavedViews';
import { byHeat, isCold, openLead } from '@/lib/ui/needs';
import { Badge, Biz, Filters, PageHead, Table, ago, cents, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';
import { LEAD_STATUSES } from '../../../../../../packages/kit/src/track/leads.ts';

export const metadata = { title: 'Leads' };
type Lead = { id: string; created_at: string; status: string; source: string; name: string; has_email: boolean; has_phone: boolean; assignee_staff_id: string | null;
  last_contact_at: string | null; next_step: string | null; value_cents: number | null; currency: string | null; url: string;
  heat?: number | null; message?: string | null };
type Row = Lead & { business: string; business_name: string };

// Leads (6.6): a live read from each business (30-second cache), split by brand; Assign and Note go to the business.
// Nothing of a lead is kept here: how hot it is (heat, each brand's own scale) and its words come with the same read. Hottest first
// (byHeat), as soon as one brand sends a score; the other sorts are in the control.
export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/leads');
  const [me, team, set] = await Promise.all([call<Me>('portal_me', s.staff_id), call<Record<string, Array<[string, string]>>>('portal_team', s.staff_id), call<Record<string, unknown>>('settings')]);
  const hours = Number(set['leads.cold_hours']) || 48, now = Date.now();
  const biz = me.businesses.filter((b) => !sp.business || b.slug === sp.business);
  const q = new URLSearchParams(Object.entries({ status: sp.status, q: sp.q, limit: '200' }).filter(([, v]) => v) as Array<[string, string]>).toString();
  const parts = await liveList<Lead>(s.sid, s.staff_id, biz, `/leads${q ? `?${q}` : ''}`);
  const all = byHeat(parts.flatMap((p) => p.rows.map((r): Row => ({ ...r, business: p.business, business_name: p.name }))));
  const heat = all.some((r) => typeof r.heat === 'number');
  const rows = all.filter((r) => sp.who === 'mine' ? r.assignee_staff_id === s.staff_id : sp.who === 'none' ? !r.assignee_staff_id && openLead(r) : sp.who === 'follow' ? openLead(r) && !!r.next_step : sp.who === 'cold' ? isCold(r, hours, now) : true);
  const cols: Array<Col<(typeof all)[number]>> = [
    { key: 'name', label: 'Lead', className: 'h-cardtitle', render: (r) => <><a href={r.url} target="_blank" rel="noreferrer">{r.name || 'No name'}</a>{r.warmth && <> <Badge s={r.warmth === 'Hot' ? 'urgent' : 'warn'}>{r.warmth}</Badge></>}{r.message && <div className="small" data-testid="lead-words">They wrote: {r.message.length > 160 ? `${r.message.slice(0, 160).trimEnd()}...` : r.message}</div>}{r.source && <div className="small muted">From {r.source}</div>}</> },
    { key: 'business_name', label: 'Brand', render: (r) => <Biz slug={r.business} name={r.business_name} /> },
    { key: 'status', label: 'Status', render: (r) => <Badge s={r.status} /> },
    { key: 'created_at', label: 'Came in', render: (r) => when(r.created_at) },
    { key: 'last_contact_at', label: 'Last contact', render: (r) => <>{r.last_contact_at ? when(r.last_contact_at) : 'never'}{isCold(r, hours, now) && <div><Badge s="warn">{`Cold, ${ago(r.last_contact_at ?? r.created_at)}`}</Badge></div>}</> },
    { key: 'next_step', label: 'Follow-up' },
    { key: 'assignee_staff_id', label: 'With', render: (r) => (r.assignee_staff_id === s.staff_id ? <b>You</b> : r.assignee_staff_id ? team[r.business]?.find(([who]) => who === r.assignee_staff_id)?.[1] ?? 'a colleague' : null) },
    { key: 'value_cents', label: 'Value', num: true, render: (r) => cents(r.value_cents, r.currency ?? 'CAD') },
    { key: 'actions', label: '', render: (r) => (
      <span className="row">
        {r.assignee_staff_id !== s.staff_id && <Act action="lead.assign" payload={{ business: r.business, id: r.id, staff_id: s.staff_id }} label="Take it" done="Assigned to you." />}
        <Act action="lead.note" payload={{ business: r.business, id: r.id }} label="Note" title={`Note on ${r.name || 'this lead'}`} submitLabel="Save" fields={[{ name: 'text', label: 'Note', type: 'textarea', required: true }]} done="Noted." />
        <Act action="lead.status" payload={{ business: r.business, id: r.id }} label="Status" title={`Status of ${r.name || 'this lead'}`} submitLabel="Save" fields={[{ name: 'status', label: 'Status', type: 'select', required: true, value: r.status,
          options: LEAD_STATUSES.map((x) => [x, x.charAt(0).toUpperCase() + x.slice(1)] as [string, string]) }]} done="Saved." />
        {(team[r.business]?.length ?? 0) > 1 && <Act action="lead.assign" payload={{ business: r.business, id: r.id }} label="Give" title={`Give ${r.name || 'this lead'} to`} fields={[{ name: 'staff_id', label: 'Who follows it up', type: 'select', required: true, value: r.assignee_staff_id ?? team[r.business]![0]![0], options: team[r.business] }]} done="Given." />}
      </span>) }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="Leads" purpose={`Live from each business. Cold means open with no contact for ${hours} hours.${heat ? ' Hot and Warm compare a lead with the hottest open one of its own brand.' : ''}`} />
      <SavedViews staff={s.staff_id} path="/leads" sp={sp} />
      <Filters base="/leads" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All brands'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <Filters base="/leads" name="who" value={sp.who ?? ''} sp={sp} options={[['', 'Everyone'], ['cold', 'Going cold'], ['none', 'Unassigned'], ['mine', 'Mine'], ['follow', 'With a follow-up']]} />
      <LiveStatus parts={parts} />
      <Table cols={cols} rows={rows} rowKey={(r) => `${r.business}:${r.id}`} {...(heat ? { givenSort: 'Hottest first' } : { defaultSort: 'newest' as const })} empty={sp.who === 'cold' ? 'No lead is going cold. Well done.' : 'No leads here. Change the filters, or wait: new ones arrive by themselves.'} testId="leads" />
    </>
  );
}
