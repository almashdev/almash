import { LiveRefresh } from '@/components/LiveRefresh';
import { when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';

interface Mail { id: string; subject: string; category: string; status: string; template: string | null; attempts: number; provider: string | null; last_error: string | null; created_at: string; sent_at: string | null }
// Every email the site queued, newest first: what it was, whether it went, through which provider. No addresses here.
export default async function Outbox() {
  const s = await requireStaff('/staff/outbox');
  const rows = await door<Mail[]>(s, 'staff_read', 'outbox');
  return (
    <>
      <LiveRefresh />
      <h1 className="h-2">Emails</h1>
      <div className="scroll"><table className="cards">
        <thead><tr><th>Queued</th><th>Subject</th><th>Kind</th><th>Status</th><th>Sent</th><th>Through</th><th>Problem</th></tr></thead>
        <tbody>
          {rows.map((m) => <tr key={m.id}><td data-l="Queued">{when(m.created_at)}</td><td data-l="Subject">{m.subject}</td><td data-l="Kind">{m.category}</td><td data-l="Status"><span className={`chip${m.status === 'failed' ? ' chip--urgent' : ''}`}>{m.status}</span></td><td data-l="Sent">{when(m.sent_at)}</td><td data-l="Through">{m.provider ?? ''}</td><td data-l="Problem">{m.last_error ?? ''}</td></tr>)}
          {rows.length ? null : <tr><td colSpan={7} className="note">No emails yet.</td></tr>}
        </tbody>
      </table></div>
    </>
  );
}
