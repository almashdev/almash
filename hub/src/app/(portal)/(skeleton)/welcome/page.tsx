import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead } from '@/components/ui';

export const metadata = { title: 'Welcome' };
type Step = { key: string; label: string; done: boolean; locked: boolean; why_locked?: string | null; joined?: boolean };
type State = { kind: string; agreement_version: string; steps: Step[]; current: string; terms: { clauses: string[] } | null; links: { team: string | null; sales: string | null } | null };
type Row = { staff_id: string; name: string; status: string; kind: string; agreement: boolean; academy: boolean; joined: boolean; tagged: boolean; nudges: number };

// Onboarding in a fixed order: the staff agreement, then the academy, then the team's WhatsApp group (links stay locked
// until the first two are done) and the member tag. Admins and the owner see the people still on the way.
export default async function Welcome() {
  const s = await requireStaff();
  const [st, me, roster] = await Promise.all([
    call<State | null>('onboarding_state', s.staff_id),
    call<{ is_owner: boolean; businesses: Array<{ is_admin: boolean }> }>('portal_me', s.staff_id),
    call<Row[]>('onboarding_roster', s.staff_id)
  ]);
  const admin = me.is_owner || me.businesses.some((b) => b.is_admin);
  return (
    <>
      <PageHead title="Welcome" purpose="Three steps, in this order: sign the staff agreement, finish the academy, join the team group." />
      {st ? (
        <Card title="Your steps">
          <Kv rows={st.steps.map((x) => [x.label, x.done ? 'done' : x.locked ? (x.why_locked ?? 'locked') : x.key === st.current ? 'next' : 'waiting'])} />
          {st.current === 'agreement' && st.terms ? (
            <>
              <ul>{st.terms.clauses.map((c) => <li key={c}>{c}</li>)}</ul>
              <div className="row h-after"><Act action="onboarding.sign" payload={{ version: st.agreement_version }} label="Sign the agreement" variant="primary" done="Signed." fields={[
                { name: 'name', label: 'Type your full name to sign', type: 'text', required: true }]} /></div>
            </>
          ) : null}
          {st.current === 'academy' ? (
            <div className="row h-after"><Act action="onboarding.academy" label="I finished the academy" variant="primary" done="Saved." fields={[{ name: 'done', label: 'Yes, I finished it', type: 'bool', value: true }]} /></div>
          ) : null}
          {st.current === 'whatsapp' && st.links ? (
            <>
              <p>{st.links.team ? <a href={st.links.team} rel="noopener">Join the team group</a> : 'The team group link is not set yet.'}{st.links.sales ? <> {' '}<a href={st.links.sales} rel="noopener">Join the sales group</a></> : null}</p>
              <div className="row h-after"><Act action="onboarding.joined" label="I joined the group" variant="primary" done="Saved." fields={[]} /></div>
            </>
          ) : null}
        </Card>
      ) : <Card title="Your steps"><p>You have no onboarding steps. Nothing to do here.</p></Card>}
      {admin && roster.length ? (
        <Card title="People on the way">
          {roster.map((r) => (
            <div key={r.staff_id} className="row">
              <span>{r.name} ({r.kind}): agreement {r.agreement ? 'signed' : 'open'}, academy {r.academy ? 'done' : 'open'}, group {r.tagged ? 'tagged' : r.joined ? 'joined, to tag' : 'open'}</span>
              {r.joined && !r.tagged ? <Act action="onboarding.tag" payload={{ staff: r.staff_id }} label="Tag as member" confirm={`Is ${r.name} in the team group? This marks it.`} done="Tagged." /> : null}
            </div>
          ))}
        </Card>
      ) : null}
      {me.is_owner ? (
        <Card title="Group links">
          <div className="row h-after"><Act action="onboarding.links" label="Set the group links" done="Saved." fields={[
            { name: 'team', label: 'Team group link', type: 'text', placeholder: 'https://chat.whatsapp.com/...' }, { name: 'sales', label: 'Sales group link', type: 'text', placeholder: 'https://chat.whatsapp.com/...' }]} /></div>
        </Card>
      ) : null}
    </>
  );
}
