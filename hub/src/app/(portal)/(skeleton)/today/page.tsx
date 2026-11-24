import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Badge, Card, Freshness, PageHead, Tiles, cents, portalLink } from '@/components/ui';

export const metadata = { title: 'Today' };
interface Col {
  slug: string; name: string; role: string; status: string; public_url: string; synced_at: string | null; not_updating: boolean; never_synced: boolean;
  counts: Record<string, number>; open_todos: number;
  todos: Array<{ id: string; title: string; priority: number; due_at: string | null; url: string; mine: boolean }>;
  alerts: Array<{ id: string; severity: string; title: string; url: string }>;
  money: { today: Array<{ currency: string; net_cents: number; orders: number }>; week: Array<{ currency: string; net_cents: number; orders: number }> } | null;
}
const METRIC: Record<string, string> = { open_leads: 'Open leads', open_orders: 'Open orders', unanswered: 'Unanswered', open_todos: 'Open to-dos' };

// Today (6.6): one column per business this person has a membership in, read only from the hub's copies (D6), so a
// stopped business shows an amber "not updating" chip and its last numbers, never an error page.
export default async function Today() {
  const s = await requireStaff('/today');
  const [cols, b] = await Promise.all([call<Col[]>('portal_today', s.staff_id), call<{ approvals: number; work: number; unseen_alerts: number }>('portal_badges', s.staff_id)]);
  return (
    <>
      <PageHead title={`Today, ${s.name.split(' ')[0]}`} purpose="Every business you work in, side by side. Numbers refresh every 30 seconds." />
      <Tiles items={[
        { k: 'To approve', v: b.approvals, href: '/inbox', warn: b.approvals > 0, sub: 'every business, one queue' },
        { k: 'Open to dos', v: b.work, href: '/inbox?tab=work' },
        { k: 'Unseen alerts', v: b.unseen_alerts, href: '/inbox?tab=work', warn: b.unseen_alerts > 0 }
      ]} />
      {!cols.length && <p className="h-empty">You have no role in any business yet. Ask the owner.</p>}
      <div className="h-grid">
        {cols.map((c) => (
          <Card key={c.slug} title={c.name} testId={`today-${c.slug}`} tone={c.not_updating ? 'warn' : undefined}
            aside={<span className="row"><Freshness syncedAt={c.synced_at} notUpdating={c.not_updating} never={c.never_synced} />{c.status !== 'live' && <Badge s={c.status} />}</span>}>
            <Tiles items={[
              { k: 'To-dos', v: c.open_todos, href: `/todos?business=${c.slug}`, warn: c.todos.some((t) => t.priority === 1) },
              ...Object.entries(c.counts).filter(([k]) => k !== 'open_todos').slice(0, 5).map(([k, v]) => ({ k: METRIC[k] ?? k.replace(/_/g, ' '), v }))
            ]} />
            {c.money && (
              <p className="small">Net today {c.money.today.map((m) => cents(m.net_cents, m.currency)).join(' + ') || cents(0)}
                {c.money.week.length ? `, last 7 days ${c.money.week.map((m) => cents(m.net_cents, m.currency)).join(' + ')}` : ''}</p>
            )}
            {c.alerts.length > 0 && (
              <ul className="h-list">{c.alerts.map((a) => <li key={a.id}><span><Badge s={a.severity} /> {a.title}</span><a href={a.url} target="_blank" rel="noreferrer">Open</a></li>)}</ul>
            )}
            <ul className="h-list">
              {c.todos.map((t) => <li key={t.id}><span>{t.priority === 1 && <Badge s="urgent">Urgent</Badge>} {t.title}{t.mine ? <span className="muted small"> (yours)</span> : null}</span><a href={t.url} target="_blank" rel="noreferrer">Open</a></li>)}
              {!c.todos.length && <li className="muted">Nothing open.</li>}
            </ul>
            <p className="row small"><Link href={`/todos?business=${c.slug}`}>All to-dos</Link><a href={portalLink(c.public_url)} target="_blank" rel="noreferrer">Open {c.name} as {c.role}</a></p>
          </Card>
        ))}
      </div>
    </>
  );
}
