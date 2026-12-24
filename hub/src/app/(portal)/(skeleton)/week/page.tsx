import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Biz, Card, PageHead, Tabs, cents, label, when } from '@/components/ui';
import { trend } from '@/lib/ui/earnings';

export const metadata = { title: 'The week' };
type Row = { slug: string; name: string; money: Array<{ currency: string; net_cents: number; prev_cents: number | null; orders: number }> | null; todos_done: number; todos_open: number; todos_late: number;
  approved: number; waiting: number; alerts: number; counts: Array<{ metric: string; first: number; last: number }> };
type Week = { from: string; to: string; businesses: Row[] };

// The week (0035): one short card per business, Monday to Sunday, against the week before. Admins and the owner. The
// same counts go by email on Monday to a person who switches it on in My settings.
export default async function WeekPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/week');
  const last = sp.week !== 'this';
  const w = await call<Week>('week_summary', s.staff_id, last);
  if (!w.businesses.length) return <PageHead title="The week" purpose="The owner and each business's admins see the week here." />;
  return (
    <>
      <PageHead title="The week" purpose={`${when(w.from, false)} to ${when(w.to, false)}, against the week before. Get it by email on Mondays: switch it on in My settings.`} />
      <Tabs current={last ? '/week' : '/week?week=this'} label="Week" items={[['/week', 'Last week'], ['/week?week=this', 'This week so far']]} />
      <div className="h-grid">
        {w.businesses.map((b) => {
          const moved = b.counts.filter((c) => c.first !== c.last && c.metric !== 'open_todos');
          return (
            <Card key={b.slug} title={<Biz slug={b.slug} name={b.name} />} id={`w-${b.slug}`} testId={`week-${b.slug}`}>
              {b.money && (b.money.length ? b.money.map((m) => { const t = last ? trend(m.net_cents, m.prev_cents) : null; return (
                <p key={m.currency} className="h-net"><b>{cents(m.net_cents, m.currency)}</b> net, {m.orders} {m.orders === 1 ? 'order' : 'orders'} {t && <span className={`h-trend ${t.dir}`}>{t.text.replace('the period', 'the week')}</span>}</p>); }) : <p className="muted">No money came in.</p>)}
              <ul className="h-list small">
                <li><span>To dos done</span><span>{b.todos_done}</span></li>
                <li><Link href={`/todos?business=${b.slug}`}>Still open</Link><span>{b.todos_open}{b.todos_late > 0 ? `, ${b.todos_late} late` : ''}</span></li>
                <li><span>Decisions made</span><span>{b.approved}{b.waiting > 0 ? `, ${b.waiting} waiting` : ''}</span></li>
                {b.alerts > 0 && <li><span>Alerts raised</span><span>{b.alerts}</span></li>}
                {moved.map((c) => <li key={c.metric}><span>{label(c.metric).replace(/^./, (x) => x.toUpperCase())}</span><span>{c.first} to {c.last}</span></li>)}
              </ul>
            </Card>);
        })}
      </div>
    </>
  );
}
