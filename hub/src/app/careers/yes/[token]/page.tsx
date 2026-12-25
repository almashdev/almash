import '../../../hub.css';
import { call } from '@/lib/db/repo';
import { SayYes } from './form';

export const metadata = { title: 'Your Almash application', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };
export const dynamic = 'force-dynamic';
type Referral = { first_name: string; role: string; summary: string; accepted: boolean; open: boolean; expired: boolean; countries: string[] };

// The button in the referral email (0036, REQ-013). Opening the page changes nothing, because mail scanners open links; the one press does.
export default async function Yes({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await call<Referral | null>('hire_referral_get', token).catch(() => null);
  const name = new Intl.DisplayNames(['en'], { type: 'region' });
  return (
    <main className="h-auth stack">
      {!r ? <><h1>Almash careers</h1><p className="alert" role="alert">This link is not valid. Open the newest email from us, or see the open roles at <a href="https://almash.ca/careers">almash.ca/careers</a>.</p></>
        : r.accepted ? <><h1>You are in, {r.first_name}</h1><p role="status">We have your application for {r.role}. We will write to you about the next step.</p></>
        : !r.open ? <><h1>{r.role}</h1><p role="status">This role is no longer open. The open roles are at <a href="https://almash.ca/careers">almash.ca/careers</a>.</p></>
        : r.expired ? <><h1>{r.role}</h1><p role="status">This link has run out. You can still apply at <a href="https://almash.ca/careers">almash.ca/careers</a>.</p></>
        : <><h1>{r.role}</h1><p>Hi {r.first_name}. {r.summary}</p><p className="muted">We use the details you already sent us. There is no form.</p>
            <SayYes token={token} role={r.role} countries={r.countries.map((c) => [c, name.of(c) ?? c])} /></>}
    </main>
  );
}
