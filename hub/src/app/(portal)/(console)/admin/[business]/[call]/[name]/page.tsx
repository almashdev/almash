import Link from 'next/link';
import { notFound } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { doorCall, doorCatalog } from '@/lib/server/door';
import { PageHead } from '@/components/ui';
import { DataView } from '@/components/DataView';
import type { Me } from '@/app/(portal)/layout';
import { recordRead } from '@/lib/ui/records';

export const metadata = { title: 'Business admin' };

// One admin view of one business, read through its own door as the signed-in person (30-second cache). A row of a list opens
// that record here too, when the business lets the hub read it.
export default async function BizView({ params, searchParams }: { params: Promise<{ business: string; call: string; name: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await params;
  const sp = await searchParams;
  const s = await requireStaff('/admin');
  const me = await call<Me>('portal_me', s.staff_id);
  const b = me.businesses.find((x) => x.slug === p.business);
  if (!b || !/^[a-z]+_read$/.test(p.call)) notFound();
  const cat = await doorCatalog(s.sid, s.staff_id, b.slug);
  const entry = (cat.rows ?? []).find((c) => c.call === p.call && c.name === p.name);
  // no list at all is a business that did not answer, not a page that does not exist
  if (!entry && !cat.rows) return (
    <>
      <PageHead title={`${b.name} admin`}><Link className="btn btn--ghost btn--sm" href="/admin">Back</Link><a className="btn btn--ghost btn--sm" href={`${b.public_url}/staff`} target="_blank" rel="noreferrer">Open {b.name} portal</a></PageHead>
      <p className="alert" role="status">{cat.message} Try again in a minute.</p>
    </>);
  if (!entry) notFound();
  const id = sp.id && /^[A-Za-z0-9_-]{1,64}$/.test(sp.id) ? sp.id : undefined;
  const r = await doorCall(s.sid, s.staff_id, b.slug, entry.call, entry.name, id ? { id } : {});
  const record = recordRead(cat.rows ?? [], entry.name);
  return (
    <>
      <PageHead title={`${b.name}: ${entry.label}`}>
        <Link className="btn btn--ghost btn--sm" href={`/admin/${b.slug}?area=${entry.area}`}>Back</Link>
        {entry.path && <a className="btn btn--ghost btn--sm" href={`${b.public_url}${entry.path}`} target="_blank" rel="noreferrer">Open in {b.name}</a>}
      </PageHead>
      {r.ok && r.data == null ? <p className="h-empty">{id ? `${b.name} has no such record, or your role cannot open it.` : 'Nothing here.'}</p>
        : r.ok ? <DataView data={r.data} base={b.public_url} list={entry.name} record={record && `/admin/${b.slug}/${record.call}/${record.name}`} />
        : <p className="alert" role="status">{r.message}</p>}
    </>
  );
}
