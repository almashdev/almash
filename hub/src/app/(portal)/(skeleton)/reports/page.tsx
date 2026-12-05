import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Card, Filters, PageHead, Table, Tiles, label, when, type Col } from '@/components/ui';

export const metadata = { title: 'Reports' };
type R = { now: Array<{ business: string; business_name: string; metric: string; value: number; synced_at: string }>;
  days: Array<{ business: string; metric: string; day: string; value: number }>; names: Record<string, string> };
const RANGES: Array<[string, string, number]> = [['', 'Last 7 days', 7], ['30', 'Last 30 days', 30], ['90', 'Last 90 days', 90]];

// Reports: every business's counts (the same ones the Today page and the weekly staff meeting use), now and by day.
export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/reports');
  const days = RANGES.find(([k]) => k === (sp.range ?? ''))?.[2] ?? 7;
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const r = await call<R>('portal_reports', s.staff_id, iso(from), iso(to));
  const biz = sp.business && r.names[sp.business] ? sp.business : '';
  const now = r.now.filter((n) => !biz || n.business === biz);
  const series = new Map<string, { business: string; metric: string; total: number; last: number; first: number; n: number }>();
  for (const d of r.days.filter((x) => !biz || x.business === biz)) {
    const k = `${d.business}:${d.metric}`;
    const e = series.get(k) ?? { business: d.business, metric: d.metric, total: 0, last: 0, first: d.value, n: 0 };
    e.total += d.value; e.last = d.value; e.n += 1; series.set(k, e);
  }
  const rows = [...series.values()].map((e) => ({ ...e, name: r.names[e.business] ?? e.business, avg: Math.round(e.total / e.n) }));
  const cols: Array<Col<(typeof rows)[number]>> = [
    { key: 'name', label: 'Business' }, { key: 'metric', label: 'Count', render: (e) => label(e.metric) },
    { key: 'first', label: 'First day', num: true }, { key: 'last', label: 'Latest day', num: true }, { key: 'avg', label: 'Daily average', num: true }
  ];
  return (
    <>
      <PageHead title="Reports" purpose="Each business's counts, as of the last sync and by day." />
      <Filters base="/reports" name="range" value={sp.range ?? ''} sp={sp} options={RANGES.map(([k, t]) => [k, t] as [string, string])} />
      <Filters base="/reports" name="business" value={biz} sp={sp} options={[['', 'All'], ...Object.entries(r.names).map(([k, v]) => [k, v] as [string, string])]} />
      {now.length > 0 && <Tiles items={now.slice(0, 12).map((n) => ({ k: `${n.business_name}: ${label(n.metric)}`, v: n.value, sub: when(n.synced_at) }))} />}
      <Card title="By day"><Table cols={cols} rows={rows} rowKey={(e) => `${e.business}:${e.metric}`} empty="No daily counts yet." testId="reports" /></Card>
    </>
  );
}
