import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { doorCatalog } from '@/lib/server/door';
import { Biz, Card, PageHead } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';
import { AREAS } from '@/lib/ui/areas';
import { listReads } from '@/lib/ui/records';

export const metadata = { title: 'Business admin' };
// Business admin (0015 bridge): every admin view each business lets the hub read, by area, opened here as the signed-in
// person. Anything the hub does not do opens in the business's own portal with one click (SSO, no second sign-in).
export default async function Admin() {
  const s = await requireStaff('/admin');
  const me = await call<Me>('portal_me', s.staff_id);
  const cats = await Promise.all(me.businesses.map(async (b) => ({ b, cat: await doorCatalog(s.sid, s.staff_id, b.slug) })));
  return (
    <>
      <PageHead title="Business admin" purpose="Each business's admin views in one place. What the hub does not do opens in the business with one click." />
      <div className="h-grid">
        {cats.map(({ b, cat }) => (
          <Card key={b.slug} id={`a-${b.slug}`} title={<Biz slug={b.slug} name={b.name} />} aside={<a className="btn btn--ghost btn--sm" href={`${b.public_url}/staff`} target="_blank" rel="noreferrer">Open portal</a>}>
            {!cat.rows ? <p className="small muted">{cat.message} Open the portal.</p> : (
              <>
              {cat.message && <p className="small muted">{cat.message} This is its last known list.</p>}
              <ul className="h-list">
                {AREAS.map(([a, l]) => { const n = listReads(cat.rows!).filter((c) => c.area === a).length; return n ? <li key={a}><Link href={`/admin/${b.slug}?area=${a}`}>{l}</Link><span className="small muted">{n}</span></li> : null; })}
              </ul>
              </>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
