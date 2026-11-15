import Link from 'next/link';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { WORK_MODE } from '@/features/careers/roles';
import { meta } from '@/lib/meta';
import { careers } from '@/server/careers';

export const metadata = meta({ title: 'Careers at Almash', path: '/careers',
  description: 'Every open role across the Almash companies in one place. Apply once, record a short video interview when it suits you, and talk to a person.' });

export default async function Careers({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const [{ roles, outside = [] }, sp] = await Promise.all([careers(), searchParams]);
  const shown = sp.business ? roles.filter((r) => r.business === sp.business) : roles;
  const away = sp.business ? outside.filter((r) => r.business === sp.business) : outside;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Careers']];
  return (
    <>
      <JsonLd path="/careers" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap">
          <h1 className="h-1">Careers at Almash</h1>
          <p className="lead">Every open role across the Almash companies is listed here. One application, a short video interview you record when it suits you, a short conversation, then an offer. No tests of any kind.</p>
          {shown.length || away.length ? (
            <div className="grid">
              {shown.map((r) => (
                <Link key={r.slug} className="card-a" href={`/careers/${r.slug}`}>
                  <h2 className="h-3">{r.title}</h2>
                  <p>{r.summary}</p>
                  <ul className="tags"><li>{r.business_name}</li><li>{WORK_MODE[r.work_mode]}</li>{r.employment ? <li>{r.employment}</li> : null}</ul>
                  <span className="more">See the {r.title} role</span>
                </Link>
              ))}
              {away.map((r) => (
                <a key={`${r.business}-${r.id}`} className="card-a" href={r.apply_url} rel="noopener">
                  <h2 className="h-3">{r.title}</h2>
                  <p>{r.summary}</p>
                  <ul className="tags"><li>PiggyBank</li>{r.location ? <li>{r.location}</li> : null}{r.type ? <li>{r.type}</li> : null}</ul>
                  <span className="more">Apply for the {r.title} role</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="lead">Every role is filled right now. New roles appear here the moment they open. <Link href="/contact">Write to Almash</Link> if you would like us to keep your details for the next one.</p>
          )}
          {sp.business && shown.length + away.length !== roles.length + outside.length ? <p style={{ marginTop: 'var(--s-6)' }}><Link href="/careers">See every open role at Almash</Link></p> : null}
        </div>
      </section>
    </>
  );
}
