import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { SavedViews } from '@/components/SavedViews';
import { Biz, Filters, PageHead, Table, label, type Col } from '@/components/ui';
import { spark } from '@/lib/ui/earnings';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Reports' };
type R = { now: Array<{ business: string; business_name: string; metric: string; value: number; synced_at: string }>;
  days: Array<{ business: string; metric: string; day: string; value: number }>; names: Record<string, string> };
const RANGES: Array<[string, string, number]> = [['', 'Last 7 days', 7], ['30', 'Last 30 days', 30], ['90', 'Last 90 days', 90]];

const rank = (m: string) => { const i = ['open_leads', 'open_orders', 'unanswered', 'open_todos'].indexOf(m); return i < 0 ? 9 : i; };

// Reports: every business's counts (the same ones the Today page and the weekly staff meeting use), now and by day: one row per business.
export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/reports');
  const days = RANGES.find(([k]) => k === (sp.range ?? ''))?.[2] ?? 7;
  // the last N days in Toronto, the businesses' own days
  const toDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());
  const from = new Date(Date.parse(`${toDay}T12:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const [r, me] = await Promise.all([call<R>('portal_reports', s.staff_id, from, toDay), call<Me>('portal_me', s.staff_id)]);
  const order = me.businesses.filter((b) => r.names[b.slug]);
  const biz = order.some((b) => b.slug === sp.business) ? sp.business! : '';
  const metrics = [...new Set([...r.now, ...r.days].map((x) => x.metric))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const cell = (slug: string, metric: string) => {
    const line = r.days.filter((d) => d.business === slug && d.metric === metric).sort((a, b) => a.day.localeCompare(b.day)).map((d) => d.value);
    return { now: r.now.find((n) => n.business === slug && n.metric === metric)?.value ?? line.at(-1) ?? null, first: line[0] ?? null, line };
  };
  const rows = order.filter((b) => !biz || b.slug === biz).map((b) => ({ slug: b.slug, name: b.name, m: Object.fromEntries(metrics.map((m) => [m, cell(b.slug, m)])) }));
  const cols: Array<Col<(typeof rows)[number]>> = [
    { key: 'name', label: 'Business', className: 'h-cardtitle', render: (b) => <Biz slug={b.slug} name={b.name} /> },
    ...metrics.map((m) => ({ key: m, label: label(m).replace(/^./, (c) => c.toUpperCase()), num: true, render: (b: (typeof rows)[number]) => {
      const c = b.m[m]!; const d = spark(c.line, 80, 20);
      return c.now === null ? null : <span className="h-stat"><b>{c.now}</b>{c.first !== null && c.first !== c.now && <span className="small muted">{c.now > c.first ? 'up' : 'down'} from {c.first}</span>}{d && <svg className="h-spark h-spark--s" viewBox="0 0 80 20" aria-hidden="true" preserveAspectRatio="none"><path d={d} /></svg>}</span>;
    } }))
  ];
  return (
    <>
      <PageHead title="Reports" purpose="Each business's counts now, and how they moved in the days you choose." />
      <SavedViews staff={s.staff_id} path="/reports" sp={sp} />
      <Filters base="/reports" name="range" value={sp.range ?? ''} sp={sp} options={RANGES.map(([k, t]) => [k, t] as [string, string])} />
      <Filters base="/reports" name="business" value={biz} sp={sp} options={[['', 'All'], ...order.map((b) => [b.slug, b.name] as [string, string])]} />
      <Table cols={cols} rows={metrics.length ? rows : []} rowKey={(b) => b.slug} sort={false} caption="Counts per business" empty="No counts yet. They arrive with the first sync of a business." testId="reports" />
    </>
  );
}
