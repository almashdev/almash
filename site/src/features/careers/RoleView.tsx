import Link from 'next/link';
import type { Country } from './countries';
import { countryParagraphs, roleCountries, roleFacts, type Role } from './roles';

// The body of a role page and of a role-in-a-country page. Every line comes from the hub's role or the clock.
export function Facts({ role, country }: { role: Role; country?: Country }) {
  return <dl className="facts">{roleFacts(role, country).map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>;
}

export function RoleBody({ role }: { role: Role }) {
  const places = roleCountries(role);
  return (
    <div className="prose" style={{ marginTop: 'var(--s-7)' }}>
      {role.duties.length ? <><h2>What you will do</h2><ul>{role.duties.map((d) => <li key={d}>{d}</li>)}</ul></> : null}
      {role.requirements.length ? <><h2>What we look for</h2><ul>{role.requirements.map((d) => <li key={d}>{d}</li>)}</ul></> : null}
      {role.process.length ? <><h2>How hiring works</h2><ol>{role.process.map((d) => <li key={d}>{d}</li>)}</ol><p>There are no tests of any kind.</p></> : null}
      {places.length ? (
        <>
          <h2>Where you can apply from</h2>
          <ul className="linklist">{places.map((c) => <li key={c.code}><Link href={`/careers/${role.slug}/${c.slug}`}>{role.title} in {c.name}</Link></li>)}</ul>
        </>
      ) : null}
    </div>
  );
}

export function CountryBody({ role, country }: { role: Role; country: Country }) {
  return (
    <div className="prose" style={{ marginTop: 'var(--s-6)' }}>
      {countryParagraphs(role, country).map((p) => <p key={p.slice(0, 32)}>{p}</p>)}
      <h2>The role in short</h2>
      <p>{role.summary}</p>
      <p><Link href={`/careers/${role.slug}`}>Read the full {role.title} role</Link></p>
    </div>
  );
}

export function roleFaq(role: Role, country?: Country): Array<{ question: string; answer: string }> {
  const out: Array<{ question: string; answer: string }> = [];
  if (role.hours || role.schedule) out.push({ question: `What are the hours for ${role.title}?`, answer: [role.hours, role.schedule].filter(Boolean).join('. ') + '.' });
  if (role.pay) out.push({ question: `What does ${role.title} pay?`, answer: role.pay });
  if (role.process.length) out.push({ question: 'How does hiring work?', answer: `${role.process.join(', then ')}. There are no tests of any kind.` });
  const places = roleCountries(role);
  if (places.length && !country) out.push({ question: 'Where can I apply from?', answer: places.map((c) => c.name).join(', ') + '.' });
  if (role.brands.length) out.push({ question: 'Which companies would I work for?', answer: role.brands.join(', ') + '.' });
  return out;
}
