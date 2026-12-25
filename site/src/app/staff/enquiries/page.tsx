import Link from 'next/link';
import { LiveRefresh } from '@/components/LiveRefresh';
import { label, when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';

interface Row { id: string; created_at: string; status: string; name: string | null; topic: string; brand: string | null; source: string; owner_name: string | null; email: string | null; phone: string | null }
const STATUSES = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];

// Enquiries, newest first, with a filter by status. Contact details are shown on the enquiry itself.
export default async function Enquiries({ searchParams }: { searchParams: Promise<{ status?: string; brand?: string }> }) {
  const s = await requireStaff('/staff/enquiries');
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status ?? '') ? sp.status! : '';
  const data = await door<{ rows: Row[]; counts: Record<string, number> }>(s, 'staff_read', 'enquiries', { status, brand: sp.brand ?? '' });
  return (
    <>
      <LiveRefresh />
      <h1 className="h-2">Enquiries</h1>
      <nav className="inline-form" aria-label="Filter by status">
        <Link className="chip" href="/staff/enquiries" aria-current={status ? undefined : 'page'}>All</Link>
        {STATUSES.map((st) => <Link key={st} className={`chip${st === 'new' ? ' chip--new' : ''}`} href={`/staff/enquiries?status=${st}`} aria-current={status === st ? 'page' : undefined}>{label(st)} {data.counts[st] ?? 0}</Link>)}
      </nav>
      <div className="scroll">
        <table className="cards">
          <thead><tr><th>Received</th><th>From</th><th>Topic</th><th>About</th><th>Status</th><th>Owner</th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <td data-l="Received">{when(r.created_at)}</td>
                <td data-l="From"><Link href={`/staff/enquiries/${r.id}`} data-guide="enquiry-open">{r.name ?? 'No name given'}</Link></td>
                <td data-l="Topic">{label(r.topic)}</td><td data-l="About">{r.brand}</td>
                <td data-l="Status"><span className={`chip${r.status === 'new' ? ' chip--new' : ''}`}>{label(r.status)}</span></td>
                <td data-l="Owner">{r.owner_name ?? ''}</td>
              </tr>
            ))}
            {data.rows.length ? null : <tr><td colSpan={6} className="note">No enquiries here yet. They arrive from the contact form on the site.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
