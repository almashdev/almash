import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { doorCall, doorCatalog } from '@/lib/server/door';
import { Biz, Card, Filters, PageHead } from '@/components/ui';
import { DataView } from '@/components/DataView';
import { LiveRefresh } from '@/components/LiveRefresh';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Visitors' };

// Visitors and the live map (0015 bridge): every business's own "who is on the site now" read, side by side, as the
// signed-in person, so Sales sees exactly what their portal shows them. Refreshed every 30 seconds.
export default async function Visitors({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/visitors');
  const me = await call<Me>('portal_me', s.staff_id);
  const list = me.businesses.filter((b) => !sp.business || b.slug === sp.business);
  const parts = await Promise.all(list.map(async (b) => {
    const cat = await doorCatalog(s.sid, s.staff_id, b.slug);
    const reads = (cat.rows ?? []).filter((c) => c.area === 'visitors' && c.call.endsWith('_read') && !/history|place|score/.test(c.name));
    const got = await Promise.all(reads.map(async (c) => ({ c, r: await doorCall(s.sid, s.staff_id, b.slug, c.call, c.name) })));
    return { b, cat, got };
  }));
  return (
    <>
      <LiveRefresh every={30} />
      <PageHead title="Visitors" purpose="Who is on each business's site now, and where. Live from each business, every 30 seconds." />
      <Filters base="/visitors" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...me.businesses.map((b) => [b.slug, b.name] as [string, string])]} />
      <div className="stack">
        {parts.map(({ b, cat, got }) => (
          <Card key={b.slug} id={`v-${b.slug}`} title={<Biz slug={b.slug} name={b.name} />} aside={<a className="small" href={`${b.public_url}/staff/visitors`} target="_blank" rel="noreferrer">Open in {b.name}</a>}>
            {!cat.rows ? <p className="small muted">{cat.message} Open it in {b.name}.</p>
              : !got.length ? <p className="small muted">{b.name} has no visitor view.</p>
              : got.map(({ c, r }) => (
                <section key={c.name} className="stack">
                  {got.length > 1 && <h3 className="small muted">{c.label}</h3>}
                  {r.ok ? <DataView data={r.data} base={b.public_url} /> : <p className="small muted">{r.message}</p>}
                </section>
              ))}
          </Card>
        ))}
      </div>
    </>
  );
}
