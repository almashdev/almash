import Link from 'next/link';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { meta } from '@/lib/meta';
import { publicSettings } from '@/server/settings';

export const metadata = meta({ title: 'Terms of use for almash.ca', path: '/terms',
  description: 'The terms for using almash.ca: what the site is for, how the Almash companies relate to it, and how to reach us with a question about them.' });

// Draft wording, pending the lawyer's review (owner step: approve in Settings).
export default async function Terms() {
  const s = await publicSettings();
  const trail: Array<[string, string?]> = [['Home', '/'], ['Terms']];
  return (
    <>
      <JsonLd path="/terms" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow prose">
          <h1 className="h-1">Terms of use</h1>
          <p>almash.ca is the site of {s.legal_entity || s.company_name}, the parent of the Almash companies. It describes the group, lists open roles and takes enquiries.</p>
          <h2>The companies</h2>
          <p>Each Almash company sells and serves through its own site under its own terms. Nothing is sold on almash.ca.</p>
          <h2>Using the site</h2>
          <p>Use the forms for real enquiries and real applications. Automated submissions and attempts to reach staff areas are blocked and logged.</p>
          <h2>Content</h2>
          <p>The names, logos and text on this site belong to Almash and its companies. Link to any page freely.</p>
          <h2>Questions</h2>
          <p>Write to us through the <Link href="/contact">Almash contact form</Link>. How we handle personal information is on the <Link href="/privacy">Almash privacy page</Link>.</p>
        </div>
      </section>
    </>
  );
}
