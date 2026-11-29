import Link from 'next/link';
import { notFound } from 'next/navigation';
import { faq } from '@kit/seo/jsonld.ts';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { jobPosting } from '@/features/careers/jobposting';
import { Facts, RoleBody, roleFaq } from '@/features/careers/RoleView';
import { fitText, gate, WORK_MODE } from '@/features/careers/roles';
import { meta } from '@/lib/meta';
import { SITE_ORIGIN } from '@/lib/site';
import { careers, gateRules } from '@/server/careers';

type Props = { params: Promise<{ role: string }> };

export async function generateMetadata({ params }: Props) {
  const { role: slug } = await params;
  const { roles } = await careers();
  const r = roles.find((x) => x.slug === slug);
  if (!r) return { robots: { index: false, follow: true } };
  const g = gate(r, roles, undefined, await gateRules());
  return meta({ title: fitText(`${r.title} job`, 20, 51, 'at Almash'), path: `/careers/${r.slug}`, noindex: !g.pass,
    description: fitText(`${r.title} at ${r.business_name}: ${WORK_MODE[r.work_mode].toLowerCase()}. ${r.summary}`, 70, 160, 'Apply online in a few minutes.') });
}

export default async function RolePage({ params }: Props) {
  const { role: slug } = await params;
  const { roles } = await careers();
  const r = roles.find((x) => x.slug === slug);
  if (!r) notFound();   // a paused or filled role answers 410 before this page (src/proxy.ts)
  const g = gate(r, roles, undefined, await gateRules());
  const path = `/careers/${r.slug}`;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Careers', '/careers'], [r.title]];
  const questions = roleFaq(r);
  return (
    <>
      <JsonLd path={path} trail={trail} nodes={[g.pass ? jobPosting(r, SITE_ORIGIN) : null, questions.length >= 3 ? faq(questions) : null]} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow">
          <p className="kicker">{r.business_name} · {WORK_MODE[r.work_mode]}</p>
          <h1 className="h-1">{r.title}</h1>
          <p className="lead">{r.summary}</p>
          <div className="actions"><Link className="btn-a btn-a--solid" href={`/careers/${r.slug}/apply`}>Apply for {r.title}</Link></div>
          <Facts role={r} />
          <RoleBody role={r} />
          {questions.length ? <div className="faq" style={{ marginTop: 'var(--s-7)' }}><h2 className="h-3">Questions</h2>{questions.map((q) => <details key={q.question}><summary>{q.question}</summary><p>{q.answer}</p></details>)}</div> : null}
          <div className="actions">
            <Link className="btn-a btn-a--solid" href={`/careers/${r.slug}/apply`}>Apply for {r.title}</Link>
            <Link className="btn-a btn-a--line" href="/careers">See every open role</Link>
          </div>
        </div>
      </section>
    </>
  );
}
