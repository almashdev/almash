import Link from 'next/link';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { meta } from '@/lib/meta';
import { brands } from '@/server/settings';

export const metadata = meta({ title: 'Almash companies', path: '/brands',
  description: 'Every company in the Almash group: what each one does, when it started and where to find it. Services, merchandise, marketing, rentals and fintech.' });

export default async function Brands() {
  const list = await brands();
  return (
    <>
      <JsonLd path="/brands" trail={[['Home', '/'], ['Companies']]} />
      <Crumbs trail={[['Home', '/'], ['Companies']]} />
      <section className="section">
        <div className="wrap">
          <h1 className="h-1">Almash companies</h1>
          <p className="lead">Each company runs on its own, with its own site and its own team. Pick one to see what it does and where to reach it.</p>
          <div className="grid">
            {list.map((b) => (
              <Link key={b.id} className="card-a" href={`/brands/${b.id}`}>
                <h2 className="h-3">{b.name}</h2>
                <p>{b.summary}</p>
                {b.since_year ? <p>Since {b.since_year}</p> : null}
                <span className="more">About {b.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
