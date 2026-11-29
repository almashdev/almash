import '@kit/learn/learn.css';
import { notFound } from 'next/navigation';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { learn } from '@/features/learn/server';
import { meta } from '@/lib/meta';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Help for visitors to Almash', path: '/help',
  description: 'How to write to Almash, apply for a role at one of its companies and stop marketing emails, step by step and in plain words.' });

export default async function Help() {
  const g = await learn.publicGuide('public').catch(() => null);
  if (!g) notFound();
  const trail: Array<[string, string?]> = [['Home', '/'], ['Help']];
  return (
    <>
      <JsonLd path="/help" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section">
        <div className="wrap narrow">
          <h1 className="h-1">{g.title}</h1>
          {g.blurb ? <p className="muted">{g.blurb}</p> : null}
          <div className="lr" style={{ marginTop: 'var(--s-6)' }}>
            {g.sections.map((s) => (
              <section key={s.slug} id={s.slug} className="lr-card lr-guide">
                <h2 className="lr-h2">{s.title}</h2>
                {/* the HTML is made by the kit's guide Markdown, which escapes everything the author typed */}
                <div className="gd" dangerouslySetInnerHTML={{ __html: s.html }} />
              </section>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
