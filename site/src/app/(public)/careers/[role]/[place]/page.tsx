import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { countryBySlug } from '@/features/careers/countries';
import { jobPosting } from '@/features/careers/jobposting';
import { CountryBody, Facts } from '@/features/careers/RoleView';
import { fitText, gate, roleCountries } from '@/features/careers/roles';
import { meta } from '@/lib/meta';
import { SITE_ORIGIN } from '@/lib/site';
import { careers, gateRules } from '@/server/careers';

// A role for one applicant country. It exists only when the hub's role lists that country; anything else is 404 before
// any text is built. It is indexed only when it passes the quality gate; otherwise people still get it, with noindex.
type Props = { params: Promise<{ role: string; place: string }> };
async function load(p: Props['params']) {
  const { role: slug, place } = await p;
  const { roles } = await careers();
  const r = roles.find((x) => x.slug === slug);
  const c = countryBySlug(place);
  if (!r || !c || !r.applicant_countries.includes(c.code)) return null;
  return { r, c, roles, g: gate(r, roles, c, await gateRules()) };
}

export async function generateMetadata({ params }: Props) {
  const x = await load(params);
  if (!x) return { robots: { index: false, follow: true } };
  return meta({ title: fitText(`${x.r.title} in ${x.c.name}`, 20, 51, 'jobs'), path: `/careers/${x.r.slug}/${x.c.slug}`, noindex: !x.g.pass,
    description: fitText(`Apply for ${x.r.title} at ${x.r.business_name} from ${x.c.name}: the hours on the ${x.c.name} clock, the steps and what the role involves.`, 70, 160, 'Apply online.') });
}

export default async function RolePlacePage({ params }: Props) {
  const x = await load(params);
  if (!x) notFound();
  const { r, c, g } = x;
  const path = `/careers/${r.slug}/${c.slug}`;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Careers', '/careers'], [r.title, `/careers/${r.slug}`], [c.name]];
  const others = roleCountries(r).filter((o) => o.code !== c.code);
  return (
    <>
      <JsonLd path={path} trail={trail} nodes={[g.pass ? jobPosting(r, SITE_ORIGIN, c) : null]} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow">
          <p className="kicker">{r.business_name} · Applicants in {c.name}</p>
          <h1 className="h-1">{r.title} in {c.name}</h1>
          <Facts role={r} country={c} />
          <CountryBody role={r} country={c} />
          <div className="actions">
            <Link className="btn-a btn-a--solid" href={`/careers/${r.slug}/apply?from=${c.code}`}>Apply from {c.name}</Link>
            <Link className="btn-a btn-a--line" href="/careers">See every open role</Link>
          </div>
          {others.length ? <><h2 className="h-3" style={{ marginTop: 'var(--s-7)' }}>Also open in</h2><ul className="linklist">{others.map((o) => <li key={o.code}><Link href={`/careers/${r.slug}/${o.slug}`}>{r.title} in {o.name}</Link></li>)}</ul></> : null}
        </div>
      </section>
    </>
  );
}
