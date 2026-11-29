'use client';
import { useActionState } from 'react';
import Script from 'next/script';
import { sendEnquiry, type FormState } from './actions';

// The enquiry form. When it cannot send it lists what is missing beside the button and keeps what was typed.
const EMPTY: FormState = { ok: false, problems: [], values: {} };
export function EnquiryForm({ brands, about, siteKey, consentText, nonce }: { brands: Array<{ id: string; name: string }>; about: string; siteKey: string | null; consentText: string; nonce?: string }) {
  const [state, action, pending] = useActionState(sendEnquiry, EMPTY);
  if (state.ok) return <div className="form-ok" role="status"><h2 className="h-3">Thanks, we got your message</h2><p>A person will reply, usually within one business day. A copy is on its way to your inbox if you gave an email address.</p></div>;
  const val = (k: string, fallback = '') => state.values[k] ?? fallback;
  return (
    <form className="form" action={action} noValidate>
      <div className="row">
        <label>Name<input name="name" autoComplete="name" required maxLength={120} defaultValue={val('name')} /></label>
        <label>Company <span className="hint">(optional)</span><input name="company" autoComplete="organization" maxLength={160} defaultValue={val('company')} /></label>
      </div>
      <div className="row">
        <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={val('email')} /></label>
        <label>Phone <span className="hint">(email or phone, one is enough)</span><input name="phone" type="tel" autoComplete="tel" maxLength={20} defaultValue={val('phone')} /></label>
      </div>
      <div className="row">
        <label>Topic
          <select name="topic" defaultValue={val('topic', about ? 'brand' : 'general')}>
            <option value="general">General question</option><option value="brand">One of our companies</option><option value="partnership">Partnership</option>
            <option value="press">Press</option><option value="investor">Investing</option><option value="careers">Careers</option>
          </select>
        </label>
        <label>About
          <select name="about" defaultValue={val('about', about)}>
            <option value="">Almash as a whole</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      </div>
      <label>Message<textarea name="message" required maxLength={2000} defaultValue={val('message')} /></label>
      <label className="check"><input type="checkbox" name="consent" /><span>{consentText}</span></label>
      <div className="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {siteKey ? <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={nonce} /><div className="cf-turnstile" data-sitekey={siteKey} /></> : null}
      {state.problems.length ? (
        <div className="form-problems" role="alert">
          <strong>{state.problems.length === 1 ? 'Fix 1 thing to continue' : `Fix these ${state.problems.length} things to continue`}</strong>
          <ul>{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      ) : null}
      <div><button className="btn-a btn-a--solid" type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Sending' : 'Send message'}</button></div>
    </form>
  );
}
