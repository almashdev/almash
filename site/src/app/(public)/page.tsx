import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { PHILOSOPHY, STORY, TIMELINE } from '@/features/home/timeline';
import { meta } from '@/lib/meta';
import { brands } from '@/server/settings';

export const metadata = meta({ title: 'Almash: practical businesses, built to last', rawTitle: true, path: '/',
  description: 'Almash is a Toronto portfolio of companies across services, commerce and technology, each built around real demand and systems that scale.' });

export default async function Home() {
  const list = await brands();
  const names = list.map((b) => b.name).join(' · ');
  return (
    <>
      <JsonLd path="/" />
      <section className="hero">
        <div className="hero-names" aria-hidden="true">{names} · {names} · {names} · {names}</div>
        <div className="wrap">
          <h1 className="h-hero">Building practical businesses across services, commerce and technology.</h1>
          <p className="lead">Almash is a portfolio of companies built around real demand, scalable systems and long-term brand value.</p>
          <div className="actions">
            <Link className="btn-a btn-a--solid" href="/brands">Explore the companies</Link>
            <Link className="btn-a btn-a--line" href="/about">Read the Almash story</Link>
          </div>
        </div>
      </section>

      <section className="section section--cream" id="portfolio">
        <div className="wrap">
          <p className="kicker">The portfolio</p>
          <h2 className="h-1">{list.length} companies, one way of working</h2>
          <div className="grid">
            {list.map((b) => (
              <Link key={b.id} className="card-a" href={`/brands/${b.id}`}>
                <h3>{b.name}</h3>
                <p>{b.summary}</p>
                <span className="more">About {b.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="story">
        <div className="wrap narrow">
          <p className="kicker">The story</p>
          <h2 className="h-1">How it started</h2>
          <div className="prose" style={{ marginTop: 'var(--s-6)' }}>
            {STORY.map((p) => <p key={p.slice(0, 24)} className="muted">{p}</p>)}
            <p><strong>Toronto, Canada.</strong></p>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap narrow">
          <p className="kicker">Timeline</p>
          <h2 className="h-1">A decade of building</h2>
          <ol className="timeline">
            {TIMELINE.map((t) => (
              <li key={`${t.year}-${t.title}`}>
                <span className="year">{t.year}</span>
                <h3>{t.title}</h3>
                <p>{t.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--cream">
        <div className="wrap">
          <blockquote className="quote">{PHILOSOPHY}</blockquote>
          <div className="actions" style={{ justifyContent: 'center' }}>
            <Link className="btn-a btn-a--solid" href="/contact">Contact Almash</Link>
            <Link className="btn-a btn-a--line" href="/careers">See open roles</Link>
          </div>
        </div>
      </section>
    </>
  );
}
