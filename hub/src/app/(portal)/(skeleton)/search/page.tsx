import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Badge, Card, PageHead, Search } from '@/components/ui';

export const metadata = { title: 'Search' };
type Hit = { business: string; business_name: string; id: string; title: string; url: string; status?: string; severity?: string };
type R = { q: string; people: Array<{ id: string; name: string | null; keys: Array<{ kind: string; value: string }> }>; todos: Hit[]; alerts: Hit[]; approvals: Hit[];
  threads: Array<{ id: string; number: string; name: string | null }> };

// One search over everything this person may see, in every business: customers, To-dos, alerts, approvals, phone threads.
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/search');
  const q = (sp.q ?? '').trim().slice(0, 80);
  const r = q.length >= 2 ? await call<R>('portal_search', s.staff_id, q) : null;
  const list = (title: string, hits: Hit[], tag: (h: Hit) => string | undefined) => hits.length > 0 && (
    <Card title={title}>
      <ul className="h-list">{hits.map((h) => (
        <li key={`${h.business}:${h.id}`}><a href={h.url} target="_blank" rel="noreferrer">{h.title}</a> <span className="muted small">{h.business_name}</span>
          {tag(h) && <> <Badge s={tag(h)!} /></>}</li>))}</ul>
    </Card>);
  const none = r && !r.people.length && !r.todos.length && !r.alerts.length && !r.approvals.length && !r.threads.length;
  return (
    <>
      <PageHead title="Search" purpose="Customers, To-dos, alerts, approvals and phone threads across your businesses. At least 2 letters.">
        <Search action="/search" value={q} placeholder="Name, phone, email or words" />
      </PageHead>
      {!r && <p className="h-empty">Type a name, a phone number or a few words.</p>}
      {none && <p className="h-empty">Nothing found for "{q}".</p>}
      {r && r.people.length > 0 && (
        <Card title="Customers"><ul className="h-list">{r.people.map((p) => <li key={p.id}><Link href={`/people?id=${p.id}`}>{p.name ?? 'No name'}</Link> <span className="muted small">{p.keys.map((k) => k.value).join(', ')}</span></li>)}</ul></Card>)}
      {r && r.threads.length > 0 && (
        <Card title="Phone threads"><ul className="h-list">{r.threads.map((t) => <li key={t.id}><Link href={`/phone?thread=${t.id}`}>{t.name ?? t.number}</Link></li>)}</ul></Card>)}
      {r && list('To-dos', r.todos, (h) => h.status)}
      {r && list('Alerts', r.alerts, (h) => h.severity)}
      {r && list('Approvals', r.approvals, (h) => h.status)}
    </>
  );
}
