import Link from 'next/link';
import { gate, roleCountries, type Role } from '@/features/careers/roles';
import { when } from '@/lib/when';
import { gateRules } from '@/server/careers';
import { env } from '@/server/env';
import { door, requireStaff } from '@/server/session';

// The careers copy as the site has it, with the search gate's verdict for each page and why. Roles are edited in the hub.
export default async function CareersAdmin() {
  const s = await requireStaff('/staff/careers');
  const [c, rules] = await Promise.all([door<{ roles: Role[]; gone: string[]; as_of: string | null }>(s, 'staff_read', 'careers'), gateRules()]);
  const rows = c.roles.flatMap((r) => [{ path: `/careers/${r.slug}`, title: r.title, g: gate(r, c.roles, undefined, rules) },
    ...roleCountries(r).map((k) => ({ path: `/careers/${r.slug}/${k.slug}`, title: `${r.title} in ${k.name}`, g: gate(r, c.roles, k, rules) }))]);
  return (
    <>
      <h1 className="h-2">Careers</h1>
      <p className="note">Roles come from the hub (last synced {when(c.as_of) || 'never'}). Add, pause or fill a role in <a href={`${env.hubPublic()}/hiring`}>hub Hiring</a>; this site follows within five minutes.</p>
      <div className="scroll"><table className="cards">
        <thead><tr><th>Page</th><th>In search</th><th>Own facts</th><th>Own words</th><th>Why not</th></tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.path}><td data-l="Page"><Link href={r.path}>{r.title}</Link></td><td data-l="In search"><span className="chip">{r.g.pass ? 'Indexed' : 'For people only'}</span></td><td data-l="Own facts">{r.g.facts}</td><td data-l="Own words">{r.g.words}</td><td data-l="Why not">{r.g.reasons.join(' ')}</td></tr>)}
          {rows.length ? null : <tr><td colSpan={5} className="note">No open roles have arrived from the hub yet.</td></tr>}
        </tbody>
      </table></div>
      {c.gone.length ? <p className="note">Filled or paused (their pages answer 410): {c.gone.join(', ')}.</p> : null}
    </>
  );
}
