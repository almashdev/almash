import { phoneText } from '@/lib/ui/format';
import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveList } from '@/lib/server/live';
import { Badge, Biz, Card, PageHead, Search, label, when } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';
import { findPages, navGroups } from '@/lib/ui/nav';

export const metadata = { title: 'Search' };
type Hit = { business: string; business_name: string; id: string; title: string; url: string; status?: string; severity?: string };
type R = { q: string; people: Array<{ id: string; name: string | null; keys: Array<{ kind: string; value: string }> }>; todos: Hit[]; alerts: Hit[]; approvals: Hit[];
  threads: Array<{ id: string; number: string; name: string | null }> };

type Lead = { id: string; name: string | null; status: string; created_at: string; url: string };
type Order = { id: string; number: string; customer_name: string | null; status: string; placed_at: string; url: string };

// One search over everything this person may see, in every business: pages, customers, leads, orders, To-dos, alerts,
// approvals, phone threads, and staff for the owner. Leads and orders are read live and matched here (name or number).
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/search');
  const q = (sp.q ?? '').trim().slice(0, 80);
  const on = q.length >= 2, me = await call<Me>('portal_me', s.staff_id);
  const [r, growth, leads, orders, staff] = await Promise.all([
    on ? call<R>('portal_search', s.staff_id, q) : null, call<boolean>('growth_can', s.staff_id),
    on ? liveList<Lead>(s.sid, s.staff_id, me.businesses, '/leads?limit=200') : [], on ? liveList<Order>(s.sid, s.staff_id, me.businesses, '/orders?limit=200') : [],
    on && s.is_owner ? call<Array<{ id: string; name: string; email: string; status: string }>>('portal_staff', s.staff_id) : []]);
  const low = q.toLowerCase(), has = (...v: Array<string | null | undefined>) => v.some((x) => x?.toLowerCase().includes(low));
  const pages = on ? findPages(navGroups({ owner: s.is_owner, admin: me.is_owner || me.businesses.some((b) => b.is_admin), money: me.businesses.some((b) => b.money), growth }).flatMap((g) => g.items), q) : [];
  const live: Hit[] = [
    ...leads.flatMap((p) => p.rows.filter((l) => has(l.name)).slice(0, 5).map((l) => ({ business: p.business, business_name: p.name, id: `lead:${l.id}`, title: `Lead: ${l.name}, ${when(l.created_at, false)}`, url: l.url, status: l.status }))),
    ...orders.flatMap((p) => p.rows.filter((o) => has(o.number, o.customer_name)).slice(0, 5).map((o) => ({ business: p.business, business_name: p.name, id: `order:${o.id}`, title: `${o.number}${o.customer_name ? `, ${o.customer_name}` : ''}, ${when(o.placed_at, false)}`, url: o.url, status: o.status })))];
  const team = staff.filter((x) => has(x.name, x.email)).slice(0, 10);
  const list = (title: string, hits: Hit[], tag: (h: Hit) => string | undefined) => hits.length > 0 && (
    <Card title={title}>
      <ul className="h-list">{hits.map((h) => (
        <li key={`${h.business}:${h.id}`}><a href={h.url} target="_blank" rel="noreferrer">{h.title}</a> <span className="muted small"><Biz slug={h.business} name={h.business_name} /></span>
          {tag(h) && <> <Badge s={tag(h)!}>{label(tag(h)).replace(/^./, (c) => c.toUpperCase())}</Badge></>}</li>))}</ul>
    </Card>);
  const none = r && !pages.length && !live.length && !team.length && !r.people.length && !r.todos.length && !r.alerts.length && !r.approvals.length && !r.threads.length;
  return (
    <>
      <PageHead title="Search" purpose="Customers, leads, orders, To-dos, alerts, approvals, phone threads and pages, across your businesses.">
        <Search action="/search" value={q} placeholder="Name, phone, email or words" />
      </PageHead>
      {!r && <p className="h-empty">Type at least 2 letters: a name, a phone number, an order number or a few words.</p>}
      {none && <p className="h-empty">Nothing found for "{q}". Try fewer letters.</p>}
      {pages.length > 0 && <Card title="Pages"><p className="row">{pages.slice(0, 6).map((p) => <Link key={p.href} className="btn btn--ghost btn--sm" href={p.href}>{p.text}</Link>)}</p></Card>}
      {r && r.people.length > 0 && (
        <Card title="Customers"><ul className="h-list">{r.people.map((p) => <li key={p.id}><Link href={`/people?id=${p.id}`}>{p.name ?? 'No name'}</Link> <span className="muted small">{p.keys.map((k) => k.value).join(', ')}</span></li>)}</ul></Card>)}
      {r && r.threads.length > 0 && (
        <Card title="Phone threads"><ul className="h-list">{r.threads.map((t) => <li key={t.id}><Link href={`/phone?thread=${t.id}`}>{t.name ?? phoneText(t.number)}</Link></li>)}</ul></Card>)}
      {list('Leads and orders', live, (h) => h.status)}
      {r && list('To-dos', r.todos, (h) => h.status)}
      {r && list('Alerts', r.alerts, (h) => h.severity)}
      {r && list('Approvals', r.approvals, (h) => h.status)}
      {team.length > 0 && <Card title="Staff"><ul className="h-list">{team.map((x) => <li key={x.id}><Link href={`/staff?sessions=${x.id}`}>{x.name}</Link> <span className="muted small">{x.email}</span></li>)}</ul></Card>}
    </>
  );
}
