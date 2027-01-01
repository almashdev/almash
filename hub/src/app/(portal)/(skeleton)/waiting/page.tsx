import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Badge, Biz, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'People waiting' };
type Row = { business: string; business_name: string; id: string; kind: string; who: string | null; title: string; detail: string | null; url: string; since: string; minutes: number };
const KIND: Record<string, string> = { lead: 'New lead', request: 'New request', chat: 'Live chat', message: 'Message' };
const wait = (m: number) => (m >= 2880 ? `${Math.floor(m / 1440)} days` : m >= 120 ? `${Math.floor(m / 60)} hours` : m === 1 ? '1 minute' : `${Math.max(m, 0)} minutes`);

// Every person who waits for an answer, in every business (0047): new leads and requests, live chats and messages. The one who
// waited longest is first; the button opens the right page of that business. A row leaves by itself once it is answered there.
export default async function Waiting({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/waiting');
  const [me, all] = await Promise.all([call<Me>('portal_me', s.staff_id), call<Row[]>('portal_waiting', s.staff_id, null)]);
  const rows = all.filter((r) => (!sp.business || r.business === sp.business) && (!sp.kind || r.kind === sp.kind));
  const n = (test: (r: Row) => boolean) => { const c = all.filter(test).length; return c ? ` (${c})` : ''; };
  const cols: Array<Col<Row>> = [
    { key: 'title', label: 'What they want', className: 'h-cardtitle', render: (r) => <><b>{r.who ? `${r.who}: ` : ''}{r.title}</b>{r.detail && <div className="small muted">{r.detail}</div>}</> },
    { key: 'business_name', label: 'Brand', render: (r) => <Biz slug={r.business} name={r.business_name} /> },
    { key: 'kind', label: 'Kind', render: (r) => <Badge s="info">{KIND[r.kind] ?? r.kind}</Badge> },
    { key: 'minutes', label: 'Waiting', render: (r) => <>{wait(r.minutes)}<div className="small muted">since {when(r.since)}</div></> },
    { key: 'actions', label: '', render: (r) => <a className="btn btn--sm" href={r.url} target="_blank" rel="noreferrer">Answer<span className="vh"> {r.who ?? r.title}, {r.business_name}</span></a> }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="People waiting" purpose="Everyone who waits for an answer, in every brand. Longest first. A row leaves by itself once it is answered." />
      {me.businesses.length > 1 && <Filters base="/waiting" name="business" value={sp.business ?? ''} sp={sp} options={[['', `All brands${n(() => true)}`], ...me.businesses.map((b) => [b.slug, `${b.name}${n((r) => r.business === b.slug)}`] as [string, string])]} />}
      <Filters base="/waiting" name="kind" value={sp.kind ?? ''} sp={sp} options={[['', 'Everything'], ...Object.entries(KIND).map(([k, v]) => [k, `${v}${n((r) => r.kind === k)}`] as [string, string])]} />
      <Table cols={cols} rows={rows} rowKey={(r) => `${r.business}:${r.id}`} sort={false} empty={sp.business || sp.kind ? 'Nobody waits here. Change the filters to see the rest.' : 'Nobody is waiting. Well done.'} testId="waiting" />
    </>
  );
}
