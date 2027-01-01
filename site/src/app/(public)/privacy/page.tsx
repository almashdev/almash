import Link from 'next/link';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { meta } from '@/lib/meta';
import { publicSettings } from '@/server/settings';

export const metadata = meta({ title: 'Privacy at Almash', path: '/privacy',
  description: 'What almash.ca collects when you write to us or apply for a role, why, how long it is kept, and how to ask for a copy or have it removed.' });

// Draft wording, pending the lawyer's review (owner step: approve in Settings). Facts match what the site does.
export default async function Privacy() {
  const s = await publicSettings();
  const who = s.legal_entity || s.company_name;
  const trail: Array<[string, string?]> = [['Home', '/'], ['Privacy']];
  return (
    <>
      <JsonLd path="/privacy" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow prose">
          <h1 className="h-1">Privacy at Almash</h1>
          <p>This page covers almash.ca, run by {who}{s.mailing_address ? `, ${s.mailing_address}` : `, ${s.company_location}`}. Each Almash company has its own site and its own privacy page.</p>
          <h2>What we collect</h2>
          <ul>
            <li><strong>When you write to us:</strong> your name, your email address or phone number, your company if you give it, and your message.</li>
            <li><strong>When you apply for a role:</strong> your name, contact details, country and your answers. Applications are kept in the Almash hiring system.</li>
            <li><strong>When you browse:</strong> the pages viewed, the referring site and the kind of device, tied to a short code made from your address that changes daily. We store that code, never the address itself. There are no advertising trackers and no third-party analytics. To show how many people are on the site, we also note which page is open and when, the referring source and kind of device, and, if our network provides it, the country, region, city and a position rounded to about 1 km.</li>
          </ul>
          <h2>What we use it for</h2>
          <p>To reply to you, to consider your application, and to keep the site working and safe. We email news only if you ticked the box asking for it, and every such email has an unsubscribe link that works in one click.</p>
          <h2>Each company keeps its own consent</h2>
          <p>Agreeing to hear from Almash covers Almash only. It never adds you to another company&apos;s list.</p>
          <h2>Who sees it</h2>
          <p>Almash staff who answer enquiries and hiring, and the services that carry our email and protect our forms from bots. We do not sell personal information.</p>
          <h2>How long we keep it</h2>
          <p>Browsing records are deleted after 90 days, and the record of who is on the site now after about 8 days. If your browser asks not to be tracked, we do not make that record. Enquiries and applications are kept while they are useful for the conversation and removed on request.</p>
          <h2>Your choices</h2>
          <p>Ask for a copy of what we hold, a correction, or removal through the <Link href="/contact">Almash contact form</Link>.</p>
        </div>
      </section>
    </>
  );
}
