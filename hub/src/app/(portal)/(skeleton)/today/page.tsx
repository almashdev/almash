import Link from 'next/link';
import { Suspense, type ComponentProps } from 'react';
import { TodayHero } from '../../../../../../packages/kit/src/ui/today.tsx';
import '../../../../../../packages/kit/src/ui/today.css';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveList } from '@/lib/server/live';
import { Act } from '@/components/Act';
import { AlertLink } from '@/components/AlertLink';
import { LiveRefresh } from '@/components/LiveRefresh';
import { Badge, Biz, Card, Freshness, More, ago, cents, label, portalLink, when } from '@/components/ui';
import type { Approval } from '@/components/ApprovalQueue';
import { isCold, needsNow, todayLead } from '@/lib/ui/needs';

export const metadata = { title: 'Today' };
type Money = Array<{ currency: string; net_cents: number; orders: number }>;
interface Col {
  slug: string; name: string; role: string; status: string; public_url: string; synced_at: string | null; not_updating: boolean; never_synced: boolean;
  counts: Record<string, number>; open_todos: number;
  todos: Array<{ id: string; title: string; priority: number; due_at: string | null; url: string; mine: boolean }>;
  alerts: Array<{ id: string; severity: string; title: string; url: string }>;
  money: { today: Money; week: Money } | null;
}
type Health = { business: string; up: boolean | null; since: string | null; checked_at: string | null; version: string | null; version_at: string | null; schema: string | null; db_schema: string | null; message: string | null;
  last_paid_day: string | null; failing: Array<{ job: string; at: string; note: string | null }> };
type Lead = { id: string; created_at: string; status: string; last_contact_at: string | null };
const sum = (m: Money) => m.map((x) => cents(x.net_cents, x.currency)).join(' + ') || cents(0);
const METRIC: Record<string, string> = { open_leads: 'Open leads', open_orders: 'Open orders' };
const HeroLink = (p: ComponentProps<typeof Link>) => <Link prefetch={false} {...p} />;
const toronto = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', ...o }).format(new Date());
const greeting = () => { const h = Number(toronto({ hour: 'numeric', hourCycle: 'h23' })); return `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}`; };

// The newest lead of each brand and the ones going cold: read live, so it arrives after the rest of the page.
async function Leads({ sid, staff, cols }: { sid: string; staff: string; cols: Col[] }) {
  const [parts, set] = await Promise.all([liveList<Lead>(sid, staff, cols, '/leads?limit=200'), call<Record<string, unknown>>('settings')]);
  const hours = Number(set['leads.cold_hours']) || 48, now = Date.now();
  const got = parts.filter((p) => p.rows.length);
  if (!got.length) return null;
  const cold = got.reduce((n, p) => n + p.rows.filter((l) => isCold(l, hours, now)).length, 0);
  const newest = got.map((p) => ({ slug: p.business, name: p.name, at: p.rows.reduce((m, l) => (l.created_at > m ? l.created_at : m), '') })).filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Card title="Leads" testId="today-leads" aside={<Link className="btn btn--ghost btn--sm" href="/leads">All leads</Link>}>
      {cold > 0 && <ul className="today-rows"><li className="today-row"><div className="today-row__main"><Link className="today-row__open" href="/leads?who=cold">{cold} going cold</Link><p className="small muted">No contact for {hours} hours or more.</p></div></li></ul>}
      <More label="The newest of each brand"><p className="h-dots small">{newest.map((x) => <Link key={x.slug} href={`/leads?business=${x.slug}`}><Biz slug={x.slug} name={x.name} /> {ago(x.at)} ago</Link>)}</p></More>
    </Card>);
}

// Today (6.6): first what needs this person now, across every business, with the button right there; then one short card per
// business. Read only from the hub's copies (D6), so a stopped business shows its last numbers, never an error page.
export default async function Today() {
  const s = await requireStaff('/today');
  const [cols, b, work, q, health] = await Promise.all([call<Col[]>('portal_today', s.staff_id), call<{ approvals: number; waiting: number; work: number; mine: number; unseen_alerts: number }>('portal_badges', s.staff_id),
    call<Parameters<typeof needsNow>[0]>('portal_work', s.staff_id, null), call<{ rows: Approval[]; by_business: Record<string, number> }>('portal_approvals', s.staff_id, null, null, 'pending'), call<Health[]>('brand_health', s.staff_id)]);
  const needs = needsNow(work, q.rows, Date.now());
  const h = new Map(health.map((x) => [x.business, x]));
  const stale = cols.filter((c) => c.not_updating || h.get(c.slug)?.up === false).map((c) => c.name);
  const money = cols.some((c) => c.money);
  return (
    <>
      <LiveRefresh />
      <TodayHero link={HeroLink} eyebrow={toronto({ weekday: 'long', month: 'long', day: 'numeric' })} title={greeting()}
        lead={cols.length ? todayLead({ waiting: b.waiting, approvals: b.approvals, more: needs.length > 0, stale })
          : 'You have no role in any business yet. Ask the owner to give you one on the Staff page.'}
        actions={cols.length ? [{ label: 'Open inbox', href: '/inbox' }, { label: 'Leads', href: '/leads' }, money ? { label: 'Earnings', href: '/money' } : { label: 'Orders', href: '/orders' }] : []}
        tiles={cols.length ? [
          { label: 'People waiting', value: b.waiting, href: '/waiting', urgent: true }, { label: 'To approve', value: b.approvals, href: '/inbox', urgent: true },
          { label: 'Open To-dos', value: b.work, href: '/todos', note: b.mine ? `${b.mine} yours` : undefined }, { label: 'New alerts', value: b.unseen_alerts, href: '/alerts', urgent: true }] : []} />
      {cols.length > 0 && (
        <Card title="Needs you now" testId="needs-now">
          {needs.length ? (
            <ul className="today-rows">{needs.map((n) => (
              <li key={`${n.type}:${n.business}:${n.id}`} className="today-row">
                <div className="today-row__main">{n.type === 'alert' ? <AlertLink className="today-row__open" business={n.business} id={n.id} url={n.url}>{n.title}</AlertLink> : <a className="today-row__open" href={n.url} target="_blank" rel="noreferrer">{n.title}</a>}<p className="small muted h-why"><Biz slug={n.business} name={n.business_name} /> {n.why}</p></div>
                <div className="today-row__acts">{n.type === 'approval'
                  ? n.can_approve ? <Act action="approval.decide" payload={{ business: n.business, id: n.id, approve: true }} label="Approve" confirm={`Approve "${n.title}" for ${n.business_name}? To read it first, open it.`} /> : <Link className="btn btn--ghost btn--sm" href="/inbox">Decide</Link>
                  : n.type === 'alert' ? <Act action="alerts.seen" payload={{ business: n.business, id: n.id }} label="Seen" />
                  : n.mine ? <Act action="todo.close" payload={{ business: n.business, id: n.id }} label="Close" fields={[{ name: 'note', label: 'Note (optional)', type: 'textarea' }]} />
                  : <Act action="todo.assign" payload={{ business: n.business, id: n.id, staff_id: s.staff_id }} label="Take it" />}</div>
              </li>))}</ul>
          ) : <p className="h-empty">Nothing presses right now. The rest is in To-dos.</p>}
        </Card>
      )}
      {cols.length > 0 && <Suspense fallback={null}><Leads sid={s.sid} staff={s.staff_id} cols={cols} /></Suspense>}
      <div className="h-grid">
        {cols.map((c) => {
          const x = h.get(c.slug); const down = x?.up === false; const failing = x?.failing ?? [];
          return (
            <Card key={c.slug} title={<Biz slug={c.slug} name={c.name} />} id={`t-${c.slug}`} testId={`today-${c.slug}`} tone={c.not_updating || down ? 'warn' : undefined}
              aside={<span className="row">{down ? <span className="h-chip h-chip--amber">Not answering for {ago(x!.since)}</span> : <Freshness syncedAt={c.synced_at} notUpdating={c.not_updating} never={c.never_synced} />}{c.status !== 'live' && <Badge s={c.status} />}</span>}>
              {c.money && <p className="h-net"><b>{sum(c.money.today)}</b> net today <span className="muted">{sum(c.money.week)} in 7 days</span></p>}
              <p className="h-dots">
                <Link href={`/todos?business=${c.slug}`}><b>{c.open_todos}</b> {c.open_todos === 1 ? 'To-do' : 'To-dos'}</Link>
                {(q.by_business[c.slug] ?? 0) > 0 && <Link href="/inbox"><b>{q.by_business[c.slug]}</b> to approve</Link>}
                {['open_leads', 'open_orders'].filter((k) => c.counts[k] !== undefined).map((k) => <Link key={k} href={`/${k === 'open_leads' ? 'leads' : 'orders'}?business=${c.slug}`}><b>{c.counts[k]}</b> {METRIC[k]!.toLowerCase()}</Link>)}
                {(c.counts.unanswered ?? 0) > 0 && <span><b>{c.counts.unanswered}</b> unanswered</span>}
              </p>
              {failing.length > 0 && <p className="small"><Badge s="warn">{failing.length === 1 ? '1 job failing' : `${failing.length} jobs failing`}</Badge></p>}
              <More label="More" testId={`more-${c.slug}`}>
                {c.alerts.length > 0 && <ul className="h-list">{c.alerts.map((a) => <li key={a.id}><span><Badge s={a.severity} /> {a.title}</span><a className="btn btn--ghost btn--sm" href={a.url} target="_blank" rel="noreferrer">Open</a></li>)}</ul>}
                {x && <ul className="h-list small">
                  <li><span>Site</span><span>{x.up === null ? 'not checked yet' : x.up ? `answering${x.checked_at ? `, checked ${ago(x.checked_at)} ago` : ''}` : x.message}</span></li>
                  {x.version_at && <li><span>Last deploy seen</span><span>{when(x.version_at)}{x.version ? `, ${x.version.slice(0, 12)}` : ''}</span></li>}
                  {x.schema && <li><span>Database</span><span>{x.schema === x.db_schema ? `up to date (${x.schema})` : `${x.db_schema}, the site expects ${x.schema}`}</span></li>}
                  <li><span>Last day with a payment</span><span>{x.last_paid_day ? when(x.last_paid_day, false) : 'none yet'}</span></li>
                  {failing.map((f) => <li key={f.job}><span>{label(f.job).replace(/-/g, ' ')} failed</span><span>{ago(f.at)} ago{f.note ? `: ${f.note}` : ''}</span></li>)}
                </ul>}
                <p><a className="btn btn--ghost btn--sm" href={portalLink(c.public_url)} target="_blank" rel="noreferrer">Open {c.name} as {label(c.role)}</a></p>
              </More>
            </Card>);
        })}
      </div>
    </>
  );
}
