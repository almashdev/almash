import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { meta } from '@/lib/meta';
import { brands } from '@/server/settings';

// One page per company with real content and a link out. The old site framed each company's site here through an open
// proxy; that is gone.
type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await brands()).find((b) => b.id === slug) ?? null;
const fit = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}.`);

export async function generateMetadata({ params }: Props) {
  const b = await find((await params).slug);
  if (!b) return {};
  const d = `${b.name} is an Almash company. ${b.summary ?? ''} ${b.since_year ? `Part of the group since ${b.since_year}.` : ''}`.replace(/\s+/g, ' ').trim();
  return meta({ title: `${b.name}: an Almash company`, path: `/brands/${b.id}`, description: fit(d.length < 70 ? `${d} See what it does and where to find it.` : d, 160) });
}

export default async function BrandPage({ params }: Props) {
  const { slug } = await params;
  const [b, all] = await Promise.all([find(slug), brands()]);
  if (!b) notFound();
  const host = b.url ? new URL(b.url).host : null;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Companies', '/brands'], [b.name]];
  return (
    <>
      <JsonLd path={`/brands/${b.id}`} trail={trail} nodes={[{ '@type': 'Organization', name: b.name, url: b.url ?? undefined, description: b.summary ?? undefined, parentOrganization: { '@id': 'https://almash.ca#organization' }, foundingDate: b.since_year ? String(b.since_year) : undefined }]} />
      <Crumbs trail={trail} />
      <section className="section">
        <div className="wrap narrow">
          <p className="kicker">An Almash company{b.since_year ? `, since ${b.since_year}` : ''}</p>
          <h1 className="h-1">{b.name}</h1>
          <p className="lead">{b.summary}</p>
          <div className="prose" style={{ marginTop: 'var(--s-6)' }}>
            <p className="muted">{b.description}</p>
          </div>
          {b.what.length ? (
            <>
              <h2 className="h-3" style={{ marginTop: 'var(--s-7)' }}>What {b.name} does</h2>
              <ul className="tags">{b.what.map((w) => <li key={w}>{w}</li>)}</ul>
            </>
          ) : null}
          <div className="actions">
            {b.url && host ? <a className="btn-a btn-a--solid" href={b.url} rel="noopener">Visit {host}</a> : null}
            <Link className="btn-a btn-a--line" href={`/contact?about=${b.id}`}>Ask Almash about {b.name}</Link>
          </div>
        </div>
      </section>
      <section className="section section--cream">
        <div className="wrap">
          <h2 className="h-2">More Almash companies</h2>
          <ul className="linklist">
            {all.filter((x) => x.id !== b.id).map((x) => <li key={x.id}><Link href={`/brands/${x.id}`}>{x.name}</Link></li>)}
          </ul>
        </div>
      </section>
    </>
  );
}
