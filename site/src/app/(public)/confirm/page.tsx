import Link from 'next/link';

// Kept from the existing site: brand apps send people here after they confirm an email address, until each brand has
// its own page on its own domain.
export const metadata = { title: 'Email confirmed | Almash', robots: { index: false, follow: true } };
export default async function Confirm({ searchParams }: { searchParams: Promise<{ error?: string; error_code?: string }> }) {
  const sp = await searchParams;
  const failed = !!(sp.error || sp.error_code);
  return (
    <section className="section">
      <div className="wrap narrow">
        <h1 className="h-1">{failed ? 'That link has expired' : 'Email confirmed'}</h1>
        <p className="lead">{failed ? 'Confirmation links work once and for a short time. Go back to the site you signed up on and ask for a new one.' : 'Thanks. Your email address is confirmed. You can close this tab and go back to the site you signed up on.'}</p>
        <div className="actions"><Link className="btn-a btn-a--line" href="/brands">Almash companies</Link></div>
      </div>
    </section>
  );
}
