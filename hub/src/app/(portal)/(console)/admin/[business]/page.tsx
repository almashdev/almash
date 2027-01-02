import Link from 'next/link';
import { notFound } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { doorCatalog } from '@/lib/server/door';
import { Filters, PageHead } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';
import { areaLabel } from '@/lib/ui/areas';
import { listReads } from '@/lib/ui/records';

export const metadata = { title: 'Business admin' };

export default async function BizAdmin({ params, searchParams }: { params: Promise<{ business: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { business } = await params;
  const sp = await searchParams;
  const s = await requireStaff('/admin');
  const me = await call<Me>('portal_me', s.staff_id);
  const b = me.businesses.find((x) => x.slug === business);
  if (!b) notFound();
  const cat = await doorCatalog(s.sid, s.staff_id, b.slug);
  const reads = listReads(cat.rows ?? []);
  const areas = [...new Set(reads.map((c) => c.area))];
  const shown = reads.filter((c) => !sp.area || c.area === sp.area);
  return (
    <>
      <PageHead title={`${b.name} admin`} purpose="Opened here as you, with your role in this business.">
        <a className="btn btn--ghost btn--sm" href={`${b.public_url}/staff`} target="_blank" rel="noreferrer">Open {b.name} portal</a>
      </PageHead>
      <Filters base={`/admin/${b.slug}`} name="area" value={sp.area ?? ''} sp={sp} options={[['', 'Every area'], ...areas.map((a) => [a, areaLabel(a)] as [string, string])]} />
      {cat.message && <p className="small muted" role="status">{b.name}: {cat.message}{cat.rows ? ' This is its last known list.' : ' Open its own portal, or try again in a minute.'}</p>}
      {!shown.length ? !cat.message && <p className="h-empty">Your role has no admin views in {b.name}.</p> : (
        <ul className="h-list">
          {shown.map((c) => (
            <li key={`${c.call}:${c.name}`}><Link href={`/admin/${b.slug}/${c.call}/${c.name}`}>{c.label}</Link>
              <span className="row small"><span className="muted">{areaLabel(c.area)}</span>{c.path && <a href={`${b.public_url}${c.path}`} target="_blank" rel="noreferrer">In {b.name}</a>}</span></li>
          ))}
        </ul>
      )}
    </>
  );
}
