import Link from 'next/link';
import { notFound } from 'next/navigation';
import { call } from '@/server/db';
import { requireStaff, tryDoor } from '@/server/session';

export const metadata = { title: 'Bug reports', robots: { index: false, follow: false } };
type Log = { at: string; kind: string; msg: string; url?: string; status?: number };
type Row = { id: string; number: string; status: string; severity: string; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ n: number }>; admin_notes?: string | null };
const STATUS: Record<string, string> = { new: 'New', triaged: 'Triaged', fixed: 'Fixed', wont_fix: "Won't fix" };
const SEV: Record<string, string> = { blocks_work: 'Blocks work', annoying: 'Annoying', cosmetic: 'Cosmetic' };
const when = (s: string) => new Date(s).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' });

// Report a bug (0019): an Admin sees every report and sets its status (the hub's Inbox lists the new ones too); staff
// see their own. ?id= opens one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff('/staff/bug-reports');
  const by = s.session.staff_id;
  if (sp.id) {
    if (!/^[0-9a-f-]{36}$/.test(sp.id)) notFound();
    const b = await call<Row>('bug_reports_read', by, { id: sp.id }).catch(() => null);
    if (!b) notFound();
    const who = await tryDoor<{ role: string; owner: boolean }>(s, 'staff_read', 'whoami');
    const admin = who.ok && (who.data.owner || who.data.role === 'admin');
    async function save(fd: FormData) {
      'use server';
      const st = await requireStaff('/staff/bug-reports');
      await call('bug_report_update', st.session.staff_id, { id: String(fd.get('id')), status: String(fd.get('status')), note: String(fd.get('note') ?? ''), fixed_in: String(fd.get('fixed_in') ?? '') });
    }
    return (
      <section className="portal-stack">
        <p><Link href="/staff/bug-reports">All bug reports</Link></p>
        <h1 className="h-2">{b.number}: {STATUS[b.status] ?? b.status}</h1>
        <p className="note">{SEV[b.severity]}, from {b.reporter?.name ?? 'staff'}, {when(b.created_at)}, on {b.page_path}</p>
        <p>{b.happened}</p>{b.expected ? <p><b>Expected:</b> {b.expected}</p> : null}{b.steps ? <pre className="akbr-pre">{b.steps}</pre> : null}
        {b.screenshots?.length ? <div className="akbr-shots">{b.screenshots.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <a key={p.n} href={`/api/bug-report?id=${b.id}&n=${p.n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${p.n}`} alt={`Picture ${p.n + 1} of ${b.number}`} loading="lazy" /></a>))}</div> : null}
        <h2>Last errors in the browser</h2>
        {b.client_logs?.length ? <div style={{ overflowX: 'auto' }}><table className="akbr-logs"><tbody>{b.client_logs.map((l, i) => <tr key={i}><td>{when(l.at)}</td><td>{l.kind}{l.status ? ` ${l.status}` : ''}</td><td>{l.msg}</td></tr>)}</tbody></table></div> : <p className="note">None were recorded.</p>}
        <h2>Browser</h2><pre className="akbr-pre">{JSON.stringify(b.context ?? {}, null, 2)}</pre>
        {admin ? <form action={save} className="inline-form">
          <input type="hidden" name="id" value={b.id} />
          <label>Status <select name="status" defaultValue={b.status}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Notes <textarea name="note" defaultValue={b.admin_notes ?? ''} maxLength={8000} /></label>
          <label>Fixed in <input name="fixed_in" maxLength={40} /></label>
          <button className="btn-s" type="submit">Save</button>
        </form> : null}
      </section>
    );
  }
  const r = await call<{ reports: Row[] }>('bug_reports_read', by, {});
  return (
    <section className="portal-stack">
      <h1 className="h-2">Bug reports</h1>
      <p className="note">What staff sent with Report a bug, newest first.</p>
      {r.reports.length ? <div style={{ overflowX: 'auto' }}><table className="cards"><thead><tr><th>Report</th><th>How bad</th><th>What happened</th><th>Status</th><th>Sent</th></tr></thead><tbody>
        {r.reports.map((b) => <tr key={b.id}><td data-l="Report"><Link href={`/staff/bug-reports?id=${b.id}`}>{b.number}</Link></td><td data-l="How bad">{SEV[b.severity]}</td><td data-l="What happened">{b.happened}</td><td data-l="Status">{STATUS[b.status]}</td><td data-l="Sent">{when(b.created_at)}</td></tr>)}
      </tbody></table></div> : <p className="note">No bug reports yet.</p>}
    </section>
  );
}
