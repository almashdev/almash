import Link from 'next/link';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { PHILOSOPHY, STORY, TIMELINE } from '@/features/home/timeline';
import { meta } from '@/lib/meta';

export const metadata = meta({ title: 'About Almash: the story since 2016', path: '/about',
  description: 'How Almash grew from a few hoverboards sold at events in 2016 into a Toronto group of companies, and the operating idea every one of them shares.' });

export default function About() {
  const trail: Array<[string, string?]> = [['Home', '/'], ['About']];
  return (
    <>
      <JsonLd path="/about" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section">
        <div className="wrap narrow">
          <h1 className="h-1">About Almash</h1>
          <div className="prose" style={{ marginTop: 'var(--s-6)' }}>
            {STORY.map((p) => <p key={p.slice(0, 24)} className="muted">{p}</p>)}
            <h2>How we work</h2>
            <p className="muted">{PHILOSOPHY}</p>
            <h2>The years so far</h2>
          </div>
          <ol className="timeline">
            {TIMELINE.map((t) => <li key={`${t.year}-${t.title}`}><span className="year">{t.year}</span><h3>{t.title}</h3><p>{t.text}</p></li>)}
          </ol>
          <div className="actions">
            <Link className="btn-a btn-a--solid" href="/brands">See the Almash companies</Link>
            <Link className="btn-a btn-a--line" href="/careers">Careers at Almash</Link>
          </div>
        </div>
      </section>
    </>
  );
}
