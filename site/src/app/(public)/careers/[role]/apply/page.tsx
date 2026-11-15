import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/Shell';
import { ApplyForm } from '@/features/careers/ApplyForm';
import { COUNTRIES } from '@/features/careers/countries';
import { roleCountries } from '@/features/careers/roles';
import { careers } from '@/server/careers';

// The one application form. Brand sites link here with the role already chosen. Never indexed: the role page is the posting.
type Props = { params: Promise<{ role: string }>; searchParams: Promise<{ from?: string }> };
export const metadata = { title: 'Apply | Almash careers', robots: { index: false, follow: true } };

export default async function Apply({ params, searchParams }: Props) {
  const [{ role: slug }, sp, { roles }, h] = await Promise.all([params, searchParams, careers(), headers()]);
  const r = roles.find((x) => x.slug === slug);
  if (!r) notFound();
  const allowed = roleCountries(r);
  const list = (allowed.length ? allowed : [...COUNTRIES]).map((c) => ({ code: c.code, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));
  const from = list.some((c) => c.code === sp.from) ? sp.from! : list.length === 1 ? list[0]!.code : '';
  const trail: Array<[string, string?]> = [['Home', '/'], ['Careers', '/careers'], [r.title, `/careers/${r.slug}`], ['Apply']];
  return (
    <>
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow">
          <p className="kicker">{r.business_name}</p>
          <h1 className="h-1">Apply for {r.title}</h1>
          <p className="lead">It takes a few minutes. After this comes a short video interview you record at any time, then a short conversation with a person. No tests of any kind.</p>
          <ApplyForm role={r.slug} roleTitle={r.title} countries={list} from={from} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null} nonce={h.get('x-nonce') ?? undefined} />
        </div>
      </section>
    </>
  );
}
