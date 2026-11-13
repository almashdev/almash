import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireOwner } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { PageHead, Table, when, type Col } from '@/components/ui';

export const metadata = { title: 'Audit' };
type A = { id: number; at: string; actor: string | null; business: string | null; action: string; target_kind: string | null; target_id: string | null; detail: Record<string, unknown> };

// Audit (owner only): the hash-chained log (10.7). "Check the chain" recomputes every hash.
export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireOwner('/audit');
  const before = /^\d+$/.test(sp.before ?? '') ? sp.before! : null;
  const action = /^[a-z_]{3,40}$/.test(sp.action ?? '') ? sp.action! : null;
  const rows = await call<A[]>('portal_audit', s.staff_id, before, action);
  const cols: Array<Col<A>> = [
    { key: 'at', label: 'When', render: (r) => when(r.at) }, { key: 'actor', label: 'Who' }, { key: 'business', label: 'Business' },
    { key: 'action', label: 'Action', render: (r) => <Link href={`/audit?action=${r.action}`}>{r.action}</Link> },
    { key: 'target', label: 'Target', render: (r) => [r.target_kind, r.target_id].filter(Boolean).join(' ') },
    { key: 'detail', label: 'Detail', render: (r) => <span className="mono">{JSON.stringify(r.detail).slice(0, 300)}</span> }
  ];
  const last = rows.at(-1);
  return (
    <>
      <PageHead title="Audit" purpose="Every sign-in, grant, change and action, append only and hash-chained.">
        <Act action="audit.check" label="Check the chain" done="Checked." />
      </PageHead>
      <Table cols={cols} rows={rows} sort={false} testId="audit" />
      {rows.length === 100 && last && <p><Link href={`/audit?${new URLSearchParams({ ...(action ? { action } : {}), before: String(last.id) })}`}>Older</Link></p>}
    </>
  );
}
