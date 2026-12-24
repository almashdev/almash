import { redirect } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { deviceName } from '@/lib/auth/customer';
import { sessionHash } from '@/lib/server/customer';
import { closeAction, signOutAction } from './actions';

export const metadata = { title: { absolute: 'Your Almash login' } };

type Home = { email: string; created_at: string; brands: Array<{ name: string; url: string; first_shared_at: string; last_used_at: string; on: boolean }>;
  sessions: Array<{ id: string; current: boolean; created_at: string; last_seen_at: string; user_agent: string | null }> };
const day = (s: string) => new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'America/Toronto' }).format(new Date(s));

// The customer's own page: the brands they opened, where they are signed in, and the way out.
export default async function MyLogin() {
  const h = await sessionHash();
  const me = h ? await call<Home | null>('customer_home', h) : null;
  if (!me) redirect('/id/sign-in');
  return (
    <>
      <div className="id-card">
        <h1>Your Almash login</h1>
        <p>Signed in as <strong>{me.email}</strong></p>
      </div>
      <section className="id-card" aria-labelledby="brands">
        <h2 id="brands">Your brands</h2>
        {me.brands.length === 0
          ? <p className="muted">None yet. On an Almash website that offers it, choose &quot;Continue with your Almash account&quot;. The website then shows up here.</p>
          : <ul className="id-list">{me.brands.map((b) => (
            <li key={b.url}><div><strong>{b.name}</strong><br /><span className="muted small">Has your email since {day(b.first_shared_at)}. Last opened {day(b.last_used_at)}.</span></div>
              {b.on ? <a className="btn btn--sm" href={`${b.url}/account/almash/start`} aria-label={`Open ${b.name}`}>Open</a> : <a className="btn btn--sm" href={b.url} aria-label={`Visit ${b.name}`}>Visit</a>}</li>))}</ul>}
      </section>
      <section className="id-card" aria-labelledby="sessions">
        <h2 id="sessions">Where you are signed in</h2>
        <ul className="id-list">{me.sessions.map((s) => (
          <li key={s.id}><div><strong>{deviceName(s.user_agent)}</strong>{s.current && ' (this browser)'}<br /><span className="muted small">Signed in {day(s.created_at)}. Last used {day(s.last_seen_at)}.</span></div>
            <form action={signOutAction}><input type="hidden" name="what" value={s.current ? 'here' : 'one'} /><input type="hidden" name="session" value={s.id} />
              <button className="btn btn--sm" type="submit" aria-label={`Sign out ${deviceName(s.user_agent)}${s.current ? ', this browser' : ''}`}>Sign out</button></form></li>))}</ul>
        <form action={signOutAction}><input type="hidden" name="what" value="everywhere" /><button className="id-link" type="submit">Sign out everywhere</button></form>
        <p className="hint">This ends your Almash login on those devices. A brand you already opened keeps you signed in on its own website until you sign out there.</p>
      </section>
      <section className="id-card">
        <details className="id-close"><summary>Close this login</summary>
          <div className="stack">
            <p>We sign you out everywhere and remove your email address and your list of brands from this login. Your accounts at the brands stay as they are. You can make a new login with the same address later.</p>
            <form action={closeAction}><button className="btn btn--danger" type="submit">Close my Almash login</button></form>
          </div>
        </details>
      </section>
    </>
  );
}
