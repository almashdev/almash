import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { liveOne } from '@/lib/server/live';
import { Act } from '@/components/Act';
import { bizHref } from '@/lib/ui/links';
import { Biz, Card, Kv, More, PageHead, Search, cents, label, when } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Customers' };
type Order = { id: string; kind: string; number: string; status: string; placed_at: string; total_cents: number; currency: string; url: string; customer_id: string | null };
type Call = { at: string; channel: string; direction: string; status: string; thread_id: string };
type Event = { at: string; business: string | null; text: string; sum: string; href: string; out: boolean };
type Key = { kind: string; value: string; verified: boolean };
type Link_ = { business: string; customer_id: string; kind: string; linked_by?: string };
type Login = { email: string; stopped_at: string | null; reason: string | null; by: string | null };
type Person = { id: string; name: string | null; keys: Key[]; links: Link_[]; login_admin?: boolean; logins?: Login[]; suggestions?: Array<{ id: number; business: string; customer_id: string; reason: string }> };
type Lookup = { name: string; since: string; orders_count: number; lifetime_cents: number; currency: string; last_order_at: string | null; open_orders: number;
  consent: { email: string; text: string }; flags: string[]; url: string };

const REASON = [{ name: 'reason', label: 'Reason', type: 'textarea' as const, required: true, hint: 'Only staff see this.' }];

// People (6.7): one person linked to their customer id in each business. The hub holds only keys and links; the rest is
// read live from each business. No export, no bulk list (at most 25 people and 50 keys per search), no consent here:
// each business's consent is shown read-only from that business.
export default async function People({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/people');
  const me = await call<Me>('portal_me', s.staff_id);
  const site = new Map(me.businesses.map((b) => [b.slug, b.public_url]));
  const names = new Map(me.businesses.map((b) => [b.slug, b.name]));
  const id = /^[0-9a-f-]{36}$/.test(sp.id ?? '') ? sp.id! : null;
  if (id) {
    const p = await call<Person | null>('person_get', s.staff_id, id);
    if (!p) return <><PageHead title="Not found" /><Link className="btn" href="/people">Back</Link></>;
    const [live, orders, calls] = await Promise.all([
      Promise.all(p.links.map((l) => liveOne<Lookup>(s.sid, l.business, `/customers/lookup?id=${encodeURIComponent(l.customer_id)}`))),
      Promise.all(p.links.map((l) => liveOne<Order[]>(s.sid, l.business, `/orders?customer_id=${encodeURIComponent(l.customer_id)}&limit=20`))),
      call<Call[]>('person_calls', s.staff_id, id)]);
    // one line of time through every business: what they ordered, and each call or text on the shared line
    const story: Event[] = [
      ...p.links.flatMap((l, i) => { const r = orders[i]!; return r.ok && Array.isArray(r.data) ? r.data.filter((o) => o?.placed_at && o.customer_id === l.customer_id).map((o) => ({ at: o.placed_at, business: l.business, text: `${label(o.kind).replace(/^./, (c) => c.toUpperCase())} ${o.number}, ${label(o.status)}`, sum: cents(o.total_cents, o.currency), href: bizHref(site.get(l.business)!, o.url), out: true })) : []; }),
      ...calls.map((c) => ({ at: c.at, business: null, text: `${c.channel === 'call' ? 'Call' : 'Text'} ${c.direction === 'in' ? 'from them' : 'to them'}, ${label(c.status)}`, sum: '', href: `/phone?thread=${c.thread_id}`, out: false }))
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
    return (
      <>
        <PageHead title={p.name ?? 'Unnamed person'} purpose="Each business's own record, side by side. A link here is not consent to message them." />
        <Kv rows={p.keys.map((k) => [k.kind, `${k.value}${k.verified ? '' : ' (not verified)'}`] as [string, string])} />
        <div className="h-grid" style={{ marginTop: 16 }}>
          {p.links.map((l, i) => {
            const r = live[i]!;
            return (
              <Card key={`${l.business}:${l.customer_id}`} id={`p-${l.business}`} title={<Biz slug={l.business} name={names.get(l.business) ?? l.business} />} aside={<Act action="person.unlink" payload={{ business: l.business, customer_id: l.customer_id }} label="Unlink" confirm="Unlink this customer from this person?" done="Unlinked." />}>
                {r.ok ? <Kv rows={[['Name', r.data.name], ['Customer since', when(r.data.since, false)], ['Orders', `${r.data.orders_count} (${r.data.open_orders} open)`],
                  ['Lifetime', cents(r.data.lifetime_cents, r.data.currency)], ['Email consent', r.data.consent?.email], ['Text consent', r.data.consent?.text],
                  ['Flags', r.data.flags?.join(', ')], ['Open', <a key="o" href={bizHref(site.get(l.business) ?? '', r.data.url)} target="_blank" rel="noreferrer">In {names.get(l.business)}</a>]]} />
                  : <p className="small muted">{r.message}</p>}
              </Card>);
          })}
        </div>
        {!!p.logins?.length && (
          <Card title="Almash login" testId="almash-login">
            <p className="small muted">The one sign-in for every website that offers it. Stopping it ends their Almash sign-ins and sends no new code. It does not close their account at a business, and a website they already opened stays open until they sign out there: close or suspend the account there too.</p>
            <ul className="h-list">{p.logins.map((g) => <li key={g.email}><span>{g.email}
              <span className="small muted"><br />{g.stopped_at ? `Stopped ${when(g.stopped_at)}${g.by ? ` by ${g.by}` : ''}: ${g.reason}` : 'Allowed'}</span></span>
              {p.login_admin && (g.stopped_at
                ? <Act key="allow" action="person.login" payload={{ person: p.id, email: g.email, stop: false }} label="Allow it again" confirm="They can sign in with a new code." fields={REASON} done="Allowed again." />
                : <Act key="stop" action="person.login" payload={{ person: p.id, email: g.email, stop: true }} label="Stop this Almash login" variant="danger" confirm="They are signed out of the Almash login and get no new code, on every website." fields={REASON} done="Stopped." />)}</li>)}</ul>
          </Card>
        )}
        {story.length > 0 && (
          <Card title="What happened, newest first" testId="person-story">
            <ul className="h-list">{story.map((e, i) => <li key={i}><span>{e.out ? <a href={e.href} target="_blank" rel="noreferrer">{e.text}</a> : <Link href={e.href}>{e.text}</Link>}
              <span className="small muted"><br />{e.business ? <Biz slug={e.business} name={names.get(e.business) ?? e.business} /> : 'The shared line'} {when(e.at)}</span></span><span>{e.sum}</span></li>)}</ul>
          </Card>
        )}
        {!!p.suggestions?.length && (
          <Card title="Possible matches to confirm">
            <ul className="h-list">{p.suggestions.map((g) => <li key={g.id}><span>{names.get(g.business)} customer {g.customer_id}: {g.reason}</span>
              <span className="row"><Act action="person.decide" payload={{ id: g.id, decision: 'linked' }} label="Same person" variant="primary" done="Linked." />
                <Act action="person.decide" payload={{ id: g.id, decision: 'rejected' }} label="Not the same" done="Rejected." /></span></li>)}</ul>
          </Card>
        )}
      </>
    );
  }
  const q = (sp.q ?? '').trim();
  const found = q.length >= 3 ? await call<Person[]>('people_search', s.staff_id, q) : [];
  const sugg = await call<Array<{ id: number; person_id: string; person_name: string | null; business: string; customer_id: string; reason: string }>>('suggestions_open', s.staff_id);
  const match = (g: (typeof sugg)[number]) => (
    <li key={g.id}><span><Link href={`/people?id=${g.person_id}`}>{g.person_name ?? 'Unnamed'}</Link> and {names.get(g.business)} customer {g.customer_id}: {g.reason}</span>
      <span className="row"><Act action="person.decide" payload={{ id: g.id, decision: 'linked' }} label="Same person" variant="primary" done="Linked." />
        <Act action="person.decide" payload={{ id: g.id, decision: 'rejected' }} label="Not the same" done="Rejected." /></span></li>);
  return (
    <>
      <PageHead title="Customers" purpose="Find a customer across your businesses by name, email or phone (at least 3 characters)." />
      <Search action="/people" value={q} placeholder="Name, email or phone" />
      {q.length >= 3 && (found.length ? (
        <ul className="h-list">{found.map((p) => <li key={p.id}><Link href={`/people?id=${p.id}`}>{p.name ?? 'Unnamed'}</Link>
          <span className="small muted">{p.links.map((l) => names.get(l.business) ?? l.business).join(', ')}</span></li>)}</ul>
      ) : <p className="h-empty">Nobody found. Try part of the name, or the last digits of the phone number.</p>)}
      {sugg.length > 0 && (
        <Card title={`Matches to confirm (${sugg.length})`} testId="matches">
          <ul className="h-list">{sugg.slice(0, 5).map(match)}</ul>
          {sugg.length > 5 && <More label={`${sugg.length - 5} more`}><ul className="h-list">{sugg.slice(5).map(match)}</ul></More>}
        </Card>
      )}
    </>
  );
}
