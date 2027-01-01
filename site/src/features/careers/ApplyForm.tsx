'use client';
import { useActionState } from 'react';
import Script from 'next/script';
import { sendApplication, type ApplyState } from './actions';

const EMPTY: ApplyState = { ok: false, problems: [], values: {} };
export function ApplyForm({ role, roleTitle, countries, from, siteKey, nonce }: { role: string; roleTitle: string; countries: Array<{ code: string; name: string }>; from: string; siteKey: string | null; nonce?: string }) {
  const [state, action, pending] = useActionState(sendApplication, EMPTY);
  if (state.ok) return <div className="form-ok" role="status"><h2 className="h-3">Application received</h2><p>Thanks for applying for {roleTitle}. A confirmation is on its way to your inbox, and the next step is a short video interview you can record at any time.</p></div>;
  const val = (k: string, fallback = '') => state.values[k] ?? fallback;
  return (
    <form className="form" action={action} noValidate>
      <input type="hidden" name="role" value={role} />
      <div className="row">
        <label>Full name<input name="name" autoComplete="name" required maxLength={120} defaultValue={val('name')} /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={val('email')} /></label>
      </div>
      <div className="row">
        <label>Phone with country code <span className="hint">(optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength={20} placeholder="+" defaultValue={val('phone')} /></label>
        <label>Country you live in
          <select name="country" required defaultValue={val('country', from)}>
            <option value="">Choose a country</option>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <label>Your experience <span className="hint">What you have done before that fits this role.</span><textarea name="experience" required maxLength={2000} defaultValue={val('experience')} /></label>
      <label>Anything else we should know <span className="hint">(optional)</span><textarea name="about" maxLength={2000} defaultValue={val('about')} /></label>
      <div className="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {siteKey ? <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={nonce} /><div className="cf-turnstile" data-sitekey={siteKey} /></> : null}
      {state.problems.length ? (
        <div className="form-problems" role="alert">
          <strong>{state.problems.length === 1 ? 'Fix 1 thing to continue' : `Fix these ${state.problems.length} things to continue`}</strong>
          <ul>{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      ) : null}
      <div><button className="btn-a btn-a--solid" type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Sending' : 'Send application'}</button></div>
    </form>
  );
}
