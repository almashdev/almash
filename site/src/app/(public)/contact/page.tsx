import { headers } from 'next/headers';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { EnquiryForm } from '@/features/enquiry/EnquiryForm';
import { CONSENT_TEXT } from '@/features/enquiry/consent';
import { meta } from '@/lib/meta';
import { brands, publicSettings } from '@/server/settings';

export const metadata = meta({ title: 'Contact Almash', path: '/contact',
  description: 'Write to Almash about a partnership, press, investing, careers or any of our companies. A person reads every message and replies within a business day.' });

export default async function Contact({ searchParams }: { searchParams: Promise<{ about?: string }> }) {
  const [list, s, sp, h] = await Promise.all([brands(), publicSettings(), searchParams, headers()]);
  const about = list.some((b) => b.id === sp.about) ? sp.about! : '';
  const trail: Array<[string, string?]> = [['Home', '/'], ['Contact']];
  return (
    <>
      <JsonLd path="/contact" trail={trail} />
      <Crumbs trail={trail} />
      <section className="section section--cream">
        <div className="wrap narrow">
          <h1 className="h-1">Contact Almash</h1>
          <p className="lead">Partnerships, press, investing, careers or a question about one of our companies. A person reads every message.</p>
          {s.contact_phone ? <p className="muted" style={{ marginTop: 'var(--s-4)' }}>Prefer to talk? Call or text <a href={`tel:${s.contact_phone.replace(/[^+0-9]/g, '')}`}>{s.contact_phone}</a>.</p> : null}
          <EnquiryForm brands={list.map((b) => ({ id: b.id, name: b.name }))} about={about} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null} consentText={CONSENT_TEXT} nonce={h.get('x-nonce') ?? undefined} />
        </div>
      </section>
    </>
  );
}
