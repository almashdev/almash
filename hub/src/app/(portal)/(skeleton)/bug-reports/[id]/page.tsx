import { notFound } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead, when } from '@/components/ui';

export const metadata = { title: 'Bug report' };
type Log = { at: string; kind: string; msg: string; url?: string; status?: number };
type Report = { id: string; number: string; status: string; severity: string; page_path: string; happened: string; expected: string | null; steps: string | null; created_at: string;
  reporter: { name: string } | null; context: Record<string, unknown>; client_logs: Log[]; screenshots: Array<{ n: number; mime: string }>; admin_notes: string | null; fixed_in: string | null };
const STATUS: Record<string, string> = { new: 'New', triaged: 'Triaged', fixed: 'Fixed', wont_fix: "Won't fix" };

// One bug report (0016): what was sent, the browser's facts and errors, the pictures; an Admin sets the status.
export default async function BugReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff(`/bug-reports/${id}`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const b = await call<Report>('bug_reports_read', s.staff_id, { id }).catch(() => null);
  if (!b) notFound();
  const admin = s.is_owner || (await call<{ businesses: Array<{ is_admin: boolean }> }>('portal_me', s.staff_id)).businesses.some((x) => x.is_admin);
  return (
    <>
      <PageHead title={`${b.number}: ${STATUS[b.status] ?? b.status}`} purpose={`From ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}`}>
        {admin && <Act action="bug.update" payload={{ id: b.id }} label="Set the status" variant="primary" done="Saved." testId="bug-update"
          fields={[{ name: 'status', label: 'Status', type: 'select', options: Object.entries(STATUS), value: b.status, required: true },
            { name: 'note', label: 'Notes', type: 'textarea', value: b.admin_notes ?? '' }, { name: 'fixed_in', label: 'Fixed in (release)', value: b.fixed_in ?? '' }]} />}
      </PageHead>
      <Card title="What happened"><p>{b.happened}</p>{b.expected && <p><b>Expected:</b> {b.expected}</p>}{b.steps && <pre className="akbr-pre">{b.steps}</pre>}</Card>
      {b.screenshots.length > 0 && <Card title="Pictures"><div className="akbr-shots">{b.screenshots.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <a key={p.n} href={`/api/bug-report?id=${b.id}&n=${p.n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${p.n}`} alt={`Picture ${p.n + 1} of ${b.number}`} loading="lazy" /></a>))}</div></Card>}
      <Card title="Browser"><Kv rows={Object.entries(b.context).map(([k, v]) => [k, String(v)])} /></Card>
      <Card title={`Last errors (${b.client_logs.length})`}>
        {b.client_logs.length ? <div className="h-scroll"><table className="akbr-logs"><thead><tr><th>When</th><th>Kind</th><th>Message</th></tr></thead>
          <tbody>{b.client_logs.map((l, i) => <tr key={i}><td>{when(l.at)}</td><td>{l.kind}{l.status ? ` ${l.status}` : ''}</td><td>{l.msg}{l.url ? <div className="small muted">{l.url}</div> : null}</td></tr>)}</tbody></table></div>
          : <p className="muted">No errors were recorded in the browser.</p>}
      </Card>
      {b.admin_notes && <Card title="Admin notes"><p>{b.admin_notes}</p>{b.fixed_in && <p className="small muted">Fixed in {b.fixed_in}</p>}</Card>}
    </>
  );
}
