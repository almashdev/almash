import Link from 'next/link';
import { notFound } from 'next/navigation';
import { label, when } from '@/lib/when';
import { door, requireStaff } from '@/server/session';
import { addNote, assign, setStatus } from '../../actions';

interface Enquiry { id: string; created_at: string; status: string; name: string | null; email: string | null; phone: string | null; company: string | null; topic: string; brand: string | null; source: string; path: string | null;
  message: string | null; consent_marketing: boolean; owner_id: string | null; last_contact_at: string | null;
  notes: Array<{ id: string; body: string; at: string; by: string }>; emails: Array<{ id: string; subject: string; status: string; at: string }> }
const STATUSES = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];

export default async function EnquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = await requireStaff(`/staff/enquiries/${id}`);
  const [e, staff, sp] = await Promise.all([door<Enquiry | null>(s, 'staff_read', 'enquiry', { id }), door<Array<{ id: string; name: string }>>(s, 'staff_read', 'staff'), searchParams]);
  if (!e) notFound();
  return (
    <>
      <p><Link href="/staff/enquiries">All enquiries</Link></p>
      <h1 className="h-2">{e.name ?? 'No name given'} <span className={`chip${e.status === 'new' ? ' chip--new' : ''}`}>{label(e.status)}</span></h1>
      {sp.problem ? <p className="msg" role="alert">{sp.problem}</p> : null}
      <section className="panel">
        <h2>The enquiry</h2>
        <table><tbody>
          <tr><th scope="row">Received</th><td>{when(e.created_at)}</td></tr>
          <tr><th scope="row">Email</th><td>{e.email ? <a href={`mailto:${e.email}`}>{e.email}</a> : 'Not given'}</td></tr>
          <tr><th scope="row">Phone</th><td>{e.phone ? <a href={`tel:${e.phone}`}>{e.phone}</a> : 'Not given'}</td></tr>
          <tr><th scope="row">Company</th><td>{e.company || 'Not given'}</td></tr>
          <tr><th scope="row">Topic</th><td>{label(e.topic)}{e.brand && e.brand !== 'almash' ? `, about ${e.brand}` : ''}</td></tr>
          <tr><th scope="row">Came from</th><td>{e.source}{e.path ? ` (${e.path})` : ''}</td></tr>
          <tr><th scope="row">Almash news</th><td>{e.consent_marketing ? 'Asked for it' : 'Did not ask for it: do not add to any list'}</td></tr>
        </tbody></table>
        {e.message ? <><h2 style={{ marginTop: 'var(--s-5)' }}>Message</h2><p style={{ whiteSpace: 'pre-wrap' }}>{e.message}</p></> : null}
      </section>
      <section className="panel">
        <h2>Move it along</h2>
        <form action={setStatus} className="inline-form">
          <input type="hidden" name="id" value={e.id} />
          <label data-guide="enquiry-status">Status <select name="status" defaultValue={e.status}>{STATUSES.map((st) => <option key={st} value={st}>{label(st)}</option>)}</select></label>
          <button className="btn-s" type="submit" data-guide="enquiry-status-save">Save status</button>
        </form>
        <p className="note">Any status other than new closes the reply to-do.</p>
        <form action={assign} className="inline-form" style={{ marginTop: 'var(--s-4)' }}>
          <input type="hidden" name="id" value={e.id} />
          <label data-guide="enquiry-owner">Owner <select name="to" defaultValue={e.owner_id ?? ''}><option value="">No one yet</option>{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <button className="btn-s btn-s--quiet" type="submit">Assign</button>
        </form>
      </section>
      <section className="panel">
        <h2>Notes</h2>
        <form action={addNote}>
          <input type="hidden" name="id" value={e.id} />
          <label data-guide="enquiry-note">Add a note <textarea name="body" maxLength={2000} required /></label>
          <p style={{ marginTop: 'var(--s-3)' }}><button className="btn-s" type="submit" data-guide="enquiry-note-add">Add note</button></p>
        </form>
        {e.notes.length ? <ul>{e.notes.map((n) => <li key={n.id}><span style={{ whiteSpace: 'pre-wrap' }}>{n.body}</span> <span className="note">{n.by}, {when(n.at)}</span></li>)}</ul> : <p className="note">No notes yet.</p>}
      </section>
      <section className="panel">
        <h2>Emails about this enquiry</h2>
        {e.emails.length ? <ul>{e.emails.map((m) => <li key={m.id}>{m.subject} <span className="chip">{m.status}</span> <span className="note">{when(m.at)}</span></li>)}</ul> : <p className="note">None.</p>}
      </section>
    </>
  );
}
