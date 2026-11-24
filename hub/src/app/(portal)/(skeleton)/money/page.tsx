import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { PageHead, Table, Tabs, Tiles, cents, when, type Col } from '@/components/ui';
import { earningsRange, RANGES, rangeHref, spark, trend } from '@/lib/ui/earnings';

export const metadata = { title: 'Earnings' };
type Row = { business: string; business_name: string; currency: string; gross_cents: number; refunds_cents: number; fees_cents: number; net_cents: number; payouts_cents: number;
  outstanding_cents: number; orders_count: number; synced_at: string; prev_net_cents: number | null; prev_gross_cents: number | null; prev_orders_count: number | null; series: Array<[string, number]> };
type All = { currency: string; gross_cents: number; refunds_cents: number; net_cents: number; payouts_cents: number; outstanding_cents: number; orders_count: number;
  prev_net_cents: number | null; prev_gross_cents: number | null; series: Array<[string, number]> };
type E = { from: string; to: string; businesses: Array<{ slug: string; name: string; public_url: string }>; rows: Row[]; all: All[] };

function Spark({ series, label }: { series: Array<[string, number]>; label: string }) {
  const d = spark(series.map((x) => x[1]), 160, 32);
  return d ? <svg className="h-spark" viewBox="0 0 160 32" role="img" aria-label={label} preserveAspectRatio="none"><path d={d} /></svg> : null;
}
function Trend({ now, prev }: { now: number; prev: number | null }) {
  const t = trend(now, prev);
  return t ? <span className={`h-trend ${t.dir}`}>{t.text}</span> : <span className="small muted">no earlier figures</span>;
}

// Earnings (6.6, 0015): revenue, refunds, payouts and what is still owed, per business and combined, for today, this
// week, this month or any range, with the same range before it for the trend. From each business's own ledger, copied
// every 10 minutes (D6); the owner and finance or admin roles only (in SQL). Nothing here moves money (D7).
export default async function Earnings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/money');
  const r = earningsRange(sp, new Date());
  const e = await call<E>('portal_earnings', s.staff_id, r.from, r.to, sp.business || null);
  if (!e.businesses.length && !sp.business) return <PageHead title="Earnings" purpose="Only the owner and finance or admin roles see earnings." />;
  const q = (extra: Record<string, string>) => { const u = new URLSearchParams({ ...(sp.range ? { range: sp.range } : {}), ...(sp.from ? { from: sp.from } : {}), ...(sp.to ? { to: sp.to } : {}), ...extra }); return `/money?${u}`; };
  const biz = sp.business ? e.businesses.find((b) => b.slug === sp.business) : null;
  const cols: Array<Col<Row>> = [
    { key: 'business_name', label: 'Business', render: (x) => biz ? x.currency : <Link href={q({ business: x.business })}>{x.business_name}</Link> },
    { key: 'gross_cents', label: 'Revenue', num: true, render: (x) => cents(x.gross_cents, x.currency) },
    { key: 'net_cents', label: 'Net', num: true, render: (x) => <>{cents(x.net_cents, x.currency)}<br /><Trend now={x.net_cents} prev={x.prev_net_cents} /></> },
    { key: 'refunds_cents', label: 'Refunds', num: true, render: (x) => cents(x.refunds_cents, x.currency) },
    { key: 'payouts_cents', label: 'Paid out', num: true, render: (x) => cents(x.payouts_cents, x.currency) },
    { key: 'outstanding_cents', label: 'Outstanding', num: true, render: (x) => cents(x.outstanding_cents, x.currency) },
    { key: 'orders_count', label: 'Orders', num: true },
    { key: 'series', label: 'Trend', render: (x) => <Spark series={x.series} label={`Net per day for ${x.business_name}`} /> },
    { key: 'synced_at', label: 'Updated', render: (x) => when(x.synced_at) }
  ];
  const days = biz ? (e.rows[0]?.series ?? []).slice().reverse().map(([day, net]) => ({ day, net, currency: e.rows[0]!.currency })) : [];
  return (
    <>
      <PageHead title={biz ? `Earnings: ${biz.name}` : 'Earnings'} purpose={`From each business's own ledger, ${when(e.from, false)} to ${when(e.to, false)}, compared with the same length of time before.`}>
        {biz && <><Link className="btn btn--ghost btn--sm" href={q({})}>All businesses</Link><a className="btn btn--ghost btn--sm" href={`${biz.public_url}/staff/money`} target="_blank" rel="noreferrer">Open {biz.name} money</a></>}
      </PageHead>
      <Tabs current={rangeHref(r.key, biz?.slug)} label="Range" items={RANGES.map(([k, t]) => [rangeHref(k, biz?.slug), t] as [string, string])} />
      <form className="h-range" action="/money">
        {biz && <input type="hidden" name="business" value={biz.slug} />}
        <input type="hidden" name="range" value="custom" />
        <div className="field"><label className="label" htmlFor="e-from">From</label><input className="input" id="e-from" type="date" name="from" defaultValue={e.from} /></div>
        <div className="field"><label className="label" htmlFor="e-to">To</label><input className="input" id="e-to" type="date" name="to" defaultValue={e.to} /></div>
        <button className="btn btn--ghost btn--sm" type="submit">Show</button>
      </form>
      {(biz ? [] : e.all).map((a) => (
        <Tiles key={a.currency} items={[
          { k: `Revenue, all businesses (${a.currency})`, v: cents(a.gross_cents, a.currency), sub: <Trend now={a.gross_cents} prev={a.prev_gross_cents} /> },
          { k: 'Net', v: cents(a.net_cents, a.currency), sub: <Trend now={a.net_cents} prev={a.prev_net_cents} /> },
          { k: 'Paid out', v: cents(a.payouts_cents, a.currency) },
          { k: 'Outstanding', v: cents(a.outstanding_cents, a.currency), warn: a.outstanding_cents > 0 },
          { k: 'Orders', v: a.orders_count, sub: <Spark series={a.series} label={`Net per day, ${a.currency}`} /> }
        ]} />
      ))}
      <Table cols={cols} rows={e.rows} rowKey={(x) => `${x.business}:${x.currency}`} sort={false} empty="No figures for this range yet." testId="earnings" />
      {biz && days.length > 0 && (
        <Table caption="Net per day" cols={[{ key: 'day', label: 'Day', render: (d) => when(d.day, false) }, { key: 'net', label: 'Net', num: true, render: (d) => cents(d.net, d.currency) }]}
          rows={days} rowKey={(d) => d.day} sort={false} testId="earnings-days" />
      )}
    </>
  );
}
