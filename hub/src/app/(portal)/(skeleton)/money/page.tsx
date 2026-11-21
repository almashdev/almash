import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Filters, PageHead, Table, Tiles, cents, when, type Col } from '@/components/ui';

export const metadata = { title: 'Money' };
type Total = { business: string; business_name: string; currency: string; gross_cents: number; refunds_cents: number; fees_cents: number; net_cents: number;
  payouts_cents: number; outstanding_cents: number; orders_count: number; synced_at: string };
type M = { totals: Total[]; all: Array<{ currency: string; net_cents: number; gross_cents: number; orders_count: number }>; days: Array<{ day: string; currency: string; net_cents: number; orders_count: number }>; businesses: string[] };

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());
const back = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

// Money (6.6): the owner and finance/admin roles only (enforced in SQL); daily figures copied from each business's own
// ledger every 10 minutes. Nothing here moves money (D7).
export default async function Money({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/money');
  const days = ({ '7': 7, '30': 30, '90': 90, '365': 365 } as Record<string, number>)[sp.range ?? '30'] ?? 30;
  const to = today();
  const m = await call<M>('portal_money', s.staff_id, back(to, days - 1), to);
  if (!m.businesses.length) return <PageHead title="Money" purpose="Only the owner and finance or admin roles see money." />;
  const cols: Array<Col<Total>> = [
    { key: 'business_name', label: 'Business' }, { key: 'currency', label: 'Cur.' },
    { key: 'gross_cents', label: 'Gross', num: true, render: (r) => cents(r.gross_cents, r.currency) },
    { key: 'refunds_cents', label: 'Refunds', num: true, render: (r) => cents(r.refunds_cents, r.currency) },
    { key: 'fees_cents', label: 'Fees', num: true, render: (r) => cents(r.fees_cents, r.currency) },
    { key: 'net_cents', label: 'Net', num: true, render: (r) => cents(r.net_cents, r.currency) },
    { key: 'payouts_cents', label: 'Paid out', num: true, render: (r) => cents(r.payouts_cents, r.currency) },
    { key: 'outstanding_cents', label: 'Outstanding', num: true, render: (r) => cents(r.outstanding_cents, r.currency) },
    { key: 'orders_count', label: 'Orders', num: true },
    { key: 'synced_at', label: 'Updated', render: (r) => when(r.synced_at) }
  ];
  return (
    <>
      <PageHead title="Money" purpose={`From each business's own ledger, ${when(back(to, days - 1), false)} to ${when(to, false)}.`} />
      <Filters base="/money" name="range" value={sp.range ?? ''} sp={sp} options={[['7', '7 days'], ['', '30 days'], ['90', '90 days'], ['365', 'A year']]} />
      <Tiles items={m.all.map((a) => ({ k: `Net, all businesses (${a.currency})`, v: cents(a.net_cents, a.currency), sub: `${a.orders_count} orders` }))} />
      <Table cols={cols} rows={m.totals} rowKey={(r) => `${r.business}:${r.currency}`} sort={false} empty="No figures yet." testId="money" />
    </>
  );
}
