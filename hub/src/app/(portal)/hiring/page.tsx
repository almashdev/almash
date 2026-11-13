import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { groupPipeline, STAGES, type Stage } from '@/lib/hiring/pipeline';
import { Act } from '@/components/Act';
import { Filters, PageHead, when } from '@/components/ui';
import type { Me } from '../layout';

export const metadata = { title: 'Hiring' };
type Cand = { id: string; business: string; business_name: string; role: string; role_label: string; name: string; email: string; phone: string | null; source: string;
  stage: string; score: number | null; next_step: string | null; next_at: string | null; created_at: string; staff_id: string | null; staff_status: string | null; enrolled: boolean | null;
  notes: Array<{ at: string; text: string; by: string | null }> };
const NEXT: Partial<Record<Stage, Array<[string, string]>>> = {
  applied: [['screen', 'Screen']], screen: [['interview', 'Interview']], interview: [['offer', 'Offer']]
};

// Hiring (owner, and admins of each business for that business): one pipeline across the businesses; Hire makes the
// staff account with the role and pushes it to the business.
export default async function Hiring({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/hiring');
  const me = await call<Me>('portal_me', s.staff_id);
  const can = me.businesses.filter((b) => b.is_admin);
  const roles = me.is_owner ? await call<Array<{ business: string; role: string; label: string }>>('portal_roles', s.staff_id) : [];
  const all = await call<Cand[]>('hire_list', s.staff_id);
  const rows = all.filter((c) => !sp.business || c.business === sp.business);
  const g = groupPipeline(rows);
  if (!can.length) return <PageHead title="Hiring" purpose="The owner and each business's admins hire here." />;
  return (
    <>
      <PageHead title="Hiring" purpose="Candidates for every business, one stage each, in order.">
        <Act action="hire.add" label="Add a candidate" variant="primary" fields={[
          { name: 'business', label: 'Business', type: 'select', required: true, options: can.map((b) => [b.slug, b.name]) },
          { name: 'role', label: 'Role', required: true, type: roles.length ? 'select' : 'text', options: roles.map((r) => [r.role, `${r.label} (${r.business})`]), hint: 'A role of that business.' },
          { name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true },
          { name: 'phone', label: 'Phone (+1...)', type: 'tel' }, { name: 'source', label: 'Where they came from' }
        ]} done="Added." />
      </PageHead>
      <Filters base="/hiring" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...can.map((b) => [b.slug, b.name] as [string, string])]} />
      <nav className="h-filters" aria-label="Pipeline stages">{STAGES.map((st) => <a key={st.key} href={`#stage-${st.key}`}>{st.label} <b>{g.counts[st.key]}</b></a>)}</nav>
      <div className="stack">
        {STAGES.map((st, i) => (
          <section key={st.key} id={`stage-${st.key}`} className="h-card" aria-labelledby={`st-${st.key}`}>
            <h2 id={`st-${st.key}`}>{i + 1}. {st.label} <span className="muted">({g.counts[st.key]})</span></h2>
            <p className="small muted">{st.hint}</p>
            {g.by[st.key].length ? (
              <ul className="h-list">{g.by[st.key].map((c) => (
                <li key={c.id}>
                  <span><b>{c.name}</b> {c.role_label}, {c.business_name}{c.score !== null ? `, score ${c.score}` : ''}, added {when(c.created_at, false)}
                    {c.next_step && <span className="small muted"><br />Next: {c.next_step}{c.next_at ? ` (${when(c.next_at)})` : ''}</span>}
                    {c.notes[0] && <span className="small muted"><br />{c.notes[0].text}</span>}</span>
                  <span className="row">
                    {(NEXT[st.key] ?? []).map(([to, l]) => <Act key={to} action="hire.move" payload={{ id: c.id, stage: to }} label={l} fields={[{ name: 'note', label: 'Note', type: 'textarea' }, { name: 'score', label: 'Score (0 to 100)', type: 'number' }, { name: 'next_step', label: 'Next step' }, { name: 'next_at', label: 'When', type: 'datetime' }]} done="Moved." />)}
                    {st.key === 'offer' && me.is_owner && <Act action="hire.make" payload={{ id: c.id }} label="Hire" variant="primary" confirm={`Hire ${c.name} as ${c.role_label} at ${c.business_name}? This makes their staff account.`} done="Hired." />}
                    {['applied', 'screen', 'interview', 'offer'].includes(st.key) && <>
                      <Act action="hire.move" payload={{ id: c.id }} label="Note" fields={[{ name: 'note', label: 'Note', type: 'textarea', required: true }]} done="Noted." />
                      <Act action="hire.move" payload={{ id: c.id, stage: 'declined' }} label="Decline" confirm={`Decline ${c.name}?`} fields={[{ name: 'note', label: 'Why (kept in the notes)', type: 'textarea' }]} done="Declined." />
                    </>}
                  </span>
                </li>))}</ul>
            ) : <p className="small muted">Nobody here.</p>}
          </section>
        ))}
      </div>
    </>
  );
}
