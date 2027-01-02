import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Biz, Filters, PageHead, Table, when, type Col } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Activity' };
type Row = { id: number; business: string; business_name: string; at: string; actor_label: string; verb: string; summary: string; url: string | null };

export default async function Activity({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/activity');
  const me = await call<Me>('portal_me', s.staff_id);
  const before = /^\d+$/.test(sp.before ?? '') ? sp.before! : null;
  const person = /^[0-9a-f-]{36}$/.test(sp.person ?? '') ? sp.person! : null;
  const rows = await call<Row[]>('portal_activity', s.staff_id, sp.business || null, person, before);
  const cols: Array<Col<Row>> = [
    { key: 'summary', label: 'What', className: 'h-cardtitle', render: (r) => (r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.summary}</a> : r.summary) },
    { key: 'business_name', label: 'Business', render: (r) => <Biz slug={r.business} name={r.business_name} /> },
    { key: 'actor_label', label: 'Who' },
    { key: 'at', label: 'When', render: (r) => when(r.at) }
  ];
  const last = rows.at(-1);
  return (
    <>
      {!before && <LiveRefresh />}
      <PageHead title="Activity" purpose="What happened in each business, newest first." />
      <Filters base="/activity" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <Table cols={cols} rows={rows} sort={false} empty={before ? 'Nothing older.' : 'Nothing happened yet. Orders, leads and changes show here as they come.'} testId="activity" />
      {rows.length === 100 && last && <p><Link className="btn btn--ghost btn--sm" href={`/activity?${new URLSearchParams({ ...(sp.business ? { business: sp.business } : {}), ...(person ? { person } : {}), before: String(last.id) })}`}>Older</Link></p>}
    </>
  );
}
