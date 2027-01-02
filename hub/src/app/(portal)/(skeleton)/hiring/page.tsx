import { call } from '@/lib/db/repo';
import { calls } from '@/lib/server/meet';
import { requireStaff } from '@/lib/server/session';
import { groupPipeline, STAGES, type Stage } from '@/lib/hiring/pipeline';
import { Act } from '@/components/Act';
import { Filters, PageHead, when } from '@/components/ui';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Hiring' };
type Cand = { id: string; business: string; business_name: string; role: string; role_label: string; name: string; email: string; phone: string | null; source: string;
  stage: string; score: number | null; next_step: string | null; next_at: string | null; created_at: string; staff_id: string | null; staff_status: string | null; enrolled: boolean | null; referred: 'sent' | 'yes' | null; refer_to: string | null;
  notes: Array<{ at: string; text: string; by: string | null }> };
type Role = { id: string; slug: string; business: string; business_name: string; grant_role: string; title: string; summary: string; duties: string[]; requirements: string[]; work_mode: string;
  employment: string | null; hours: string | null; schedule: string | null; pay: string | null; applicant_countries: string[]; brands: string[]; status: string; sort: number; candidates: number };
const MODES: Array<[string, string]> = [['remote', 'Remote'], ['in_person', 'In person'], ['hybrid', 'Hybrid'], ['remote_or_in_person', 'Remote or in person']];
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
  const names = new Map(me.businesses.map((b) => [b.slug, b.name]));
  const roles = (await call<Array<{ business: string; role: string; label: string }>>('hire_role_options', s.staff_id)).map((r) => [`${r.business}:${r.role}`, `${names.get(r.business) ?? r.business}: ${r.label}`] as [string, string]);
  const now = Date.now(), inSite = await call<boolean>('interview_in_site', calls().provider !== 'off');
  const all = await call<Cand[]>('hire_list', s.staff_id);
  const openRoles = await call<Role[]>('hire_roles', s.staff_id);
  const rows = all.filter((c) => !sp.business || c.business === sp.business);
  const g = groupPipeline(rows);
  if (!can.length) return <PageHead title="Hiring" purpose="The owner and each business's admins hire here." />;
  return (
    <>
      <PageHead title="Hiring" purpose="Candidates for every business, one stage each, in order.">
        <Act action="hire.add" label="Add a candidate" variant="primary" fields={[
          { name: 'pick', label: 'Business and role', type: 'select', required: true, options: roles },
          { name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true },
          { name: 'phone', label: 'Phone (+1...)', type: 'tel' }, { name: 'source', label: 'Where they came from' }
        ]} done="Added." />
      </PageHead>
      <section className="h-card" aria-labelledby="roles-h">
        <h2 id="roles-h">Roles on the careers page <span className="muted">({openRoles.filter((r) => r.status === 'open').length} open)</span></h2>
        <p className="small muted">An open role shows on almash.ca/careers and on its business's careers page within five minutes. Pause or fill it and it leaves both. Pay is shown on the role page only when you type it here.</p>
        <ul className="h-list">{openRoles.map((r) => {
          const fields = [
            { name: 'title', label: 'Title', required: true, value: r.title }, { name: 'summary', label: 'One or two sentences', type: 'textarea' as const, required: true, value: r.summary },
            { name: 'duties', label: 'What they will do (one per line)', type: 'textarea' as const, value: r.duties.join('\n') }, { name: 'requirements', label: 'What we look for (one per line)', type: 'textarea' as const, value: r.requirements.join('\n') },
            { name: 'work_mode', label: 'Work mode', type: 'select' as const, required: true, options: MODES, value: r.work_mode }, { name: 'employment', label: 'Type (for example Full time)', value: r.employment ?? '' },
            { name: 'hours', label: 'Hours', value: r.hours ?? '' }, { name: 'schedule', label: 'Schedule', value: r.schedule ?? '' }, { name: 'pay', label: 'Pay (shown publicly when filled in)', value: r.pay ?? '' },
            { name: 'applicant_countries', label: 'Countries people may apply from (codes: CA, PH)', value: r.applicant_countries.join(', ') }, { name: 'brands', label: 'Works for (business slugs)', value: r.brands.join(', ') },
            { name: 'sort', label: 'Order on the page', type: 'number' as const, value: String(r.sort) }];
          return (
            <li key={r.id}>
              <span><b>{r.title}</b> {r.business_name}, {r.status}, {r.candidates} in the pipeline<span className="small muted"><br />almash.ca/careers/{r.slug}</span></span>
              <span className="row">
                <Act action="hire.role.save" payload={{ slug: r.slug, business: r.business, grant_role: r.grant_role }} label="Edit" submitLabel="Save" fields={fields} done="Saved." />
                {r.status === 'open'
                  ? <><Act action="hire.role.status" payload={{ id: r.id, status: 'paused' }} label="Pause" confirm={`Pause ${r.title}? It leaves the careers pages.`} done="Paused." />
                      <Act action="hire.role.status" payload={{ id: r.id, status: 'filled' }} label="Filled" confirm={`Mark ${r.title} as filled?`} done="Filled." /></>
                  : <Act action="hire.role.status" payload={{ id: r.id, status: 'open' }} label="Reopen" variant="primary" done="Open again." />}
              </span>
            </li>);
        })}</ul>
        <Act action="hire.role.save" label="Add a role" fields={[
          { name: 'pick', label: 'Business, and the staff role a hire gets', type: 'select', required: true, options: roles },
          { name: 'slug', label: 'Address (lower case, hyphens): almash.ca/careers/...', required: true }, { name: 'title', label: 'Title', required: true },
          { name: 'summary', label: 'One or two sentences', type: 'textarea', required: true }, { name: 'duties', label: 'What they will do (one per line)', type: 'textarea' },
          { name: 'requirements', label: 'What we look for (one per line)', type: 'textarea' }, { name: 'work_mode', label: 'Work mode', type: 'select', required: true, value: 'remote', options: MODES },
          { name: 'employment', label: 'Type (for example Full time)' }, { name: 'hours', label: 'Hours' }, { name: 'schedule', label: 'Schedule' }, { name: 'pay', label: 'Pay (shown publicly when filled in)' },
          { name: 'applicant_countries', label: 'Countries people may apply from (codes: CA, PH)' }, { name: 'brands', label: 'Works for (business slugs)' }
        ]} done="Role added. It is open now." />
      </section>
      <Filters base="/hiring" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...can.map((b) => [b.slug, b.name] as [string, string])]} />
      <nav className="h-filters" aria-label="Pipeline stages">{STAGES.map((st) => <a key={st.key} href={`#stage-${st.key}`}>{st.label} <b>{g.counts[st.key]}</b></a>)}</nav>
      <div className="stack">
        {STAGES.map((st, i) => (
          <section key={st.key} id={`stage-${st.key}`} className="h-card" aria-labelledby={`st-${st.key}`}>
            <h2 id={`st-${st.key}`}>{i + 1}. {st.label} <span className="muted">({g.counts[st.key]})</span></h2>
            <p className="small muted">{st.hint}</p>
            {g.by[st.key].length ? (
              <ul className="h-list">{g.by[st.key].map((c) => (
                <li key={c.id} id={`cand-${c.id}`}>
                  <span><b>{c.name}</b> {c.role_label}, {c.business_name}{c.score !== null ? `, score ${c.score}` : ''}, added {when(c.created_at, false)}
                    {c.next_step && <span className="small muted"><br />Next: {c.next_step}{c.next_at ? ` (${when(c.next_at)})` : ''}</span>}
                    {c.notes[0] && <span className="small muted"><br />{c.notes[0].text}</span>}</span>
                  <span className="row">
                    {(NEXT[st.key] ?? []).map(([to, l]) => <Act key={to} action="hire.move" payload={{ id: c.id, stage: to }} label={l} fields={[{ name: 'note', label: 'Note', type: 'textarea' }, { name: 'score', label: 'Score (0 to 100)', type: 'number' }, { name: 'next_step', label: 'Next step' }, { name: 'next_at', label: 'When', type: 'datetime' }]} done="Moved." />)}
                    {st.key === 'interview' && <Act action="hire.move" payload={{ id: c.id }} label={c.next_at ? 'New time' : 'Set a time'} submitLabel="Save and email them" fields={[{ name: 'next_at', label: 'When', type: 'datetime', required: true }]} done="Saved. They get the invite by email." />}
                    {inSite && st.key === 'interview' && c.next_at && Date.parse(c.next_at) < now - 600_000 && <Act action="hire.noshow" payload={{ id: c.id }} label="Did not come" confirm={`Close this application? ${c.name} gets a kind email that says so, and that they may apply again.`} done="Closed." />}
                    {st.key === 'offer' && me.is_owner && <Act action="hire.make" payload={{ id: c.id }} label="Hire" variant="primary" confirm={`Hire ${c.name} as ${c.role_label} at ${c.business_name}? This makes their staff account.`} done="Hired." />}
                    {c.referred ? <span className="small muted">{c.referred === 'yes' ? 'Said yes to the referral' : 'Referral sent'}</span>
                      : c.refer_to && <Act action="hire.refer" payload={{ id: c.id }} label={`Refer to ${c.refer_to}`} confirm={`Email ${c.name} a one-click Yes for ${c.refer_to}?`} done="Email sent." />}
                    {['applied', 'screen', 'interview', 'offer'].includes(st.key) && <>
                      <Act action="hire.move" payload={{ id: c.id }} label="Note" submitLabel="Save" fields={[{ name: 'note', label: 'Note', type: 'textarea', required: true }]} done="Noted." />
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
