import { roleCountries, isRemote, type Role } from './roles.ts';
import type { Country } from './countries.ts';

// JobPosting JSON-LD (Google's rules): only on the almash.ca role page of a real open role, only for the places in its
// applicant list, never on brand sites, so one job is never posted twice. No salary unless the hub's role has one.
export function jobPosting(role: Role, origin: string, country?: Country): Record<string, unknown> {
  const places = country ? [country] : roleCountries(role);
  return {
    '@type': 'JobPosting', '@id': `${origin}/careers/${role.slug}#job`, title: role.title,
    description: [`<p>${esc(role.summary)}</p>`, role.duties.length ? `<ul>${role.duties.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '', role.requirements.length ? `<ul>${role.requirements.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''].join(''),
    datePosted: role.posted_at.slice(0, 10), directApply: true, url: `${origin}/careers/${role.slug}`,
    employmentType: /commission/i.test(role.employment ?? '') ? 'CONTRACTOR' : /part/i.test(role.employment ?? '') ? 'PART_TIME' : 'FULL_TIME',
    hiringOrganization: { '@type': 'Organization', name: role.business_name, sameAs: origin },
    ...(isRemote(role) ? { jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: places.map((c) => ({ '@type': 'Country', name: c.name })) } : {}),
    ...(!isRemote(role) || role.work_mode === 'remote_or_in_person' ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Toronto', addressRegion: 'ON', addressCountry: 'CA' } } } : {})
  };
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
