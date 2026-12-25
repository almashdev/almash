'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { requestCodeAction, useCodeAction as checkCodeAction, type CodeState, type EmailState } from '../actions';

/** Email, then the emailed code. `waiting`: this browser already asked for a code (the page was opened again). */
export function SignIn({ waiting }: { waiting: { email: string; resend_in: number } | null }) {
  const [sent, request, sending] = useActionState<EmailState, FormData>(requestCodeAction, null);
  const [used, submitCode, checking] = useActionState<CodeState, FormData>(checkCodeAction, null);
  const [email, setEmail] = useState(waiting?.email ?? '');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>(waiting ? 'code' : 'email');
  const [left, setLeft] = useState(waiting?.resend_in ?? 0);
  const [newest, setNewest] = useState<'code' | 'sent' | null>(null);   // which of the two answers came last
  const codeBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!sent) return;
    setNewest('sent');
    if (sent.sentAt) { setEmail(sent.email); setStep('code'); setCode(''); setLeft(sent.resendIn ?? 0); }
  }, [sent]);
  useEffect(() => { if (used?.error) { setNewest('code'); codeBox.current?.focus(); codeBox.current?.select(); } }, [used]);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  useEffect(() => { if (step === 'code') codeBox.current?.focus(); }, [step]);

  const sendError = newest === 'sent' ? sent?.error : undefined;
  if (step === 'email') return (
    <form action={request} className="stack" noValidate>
      <div>
        <label className="label" htmlFor="email">Email address</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required
          value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={sendError ? true : undefined} aria-describedby={sendError ? 'email-err' : 'email-hint'} />
        <p className="hint" id="email-hint">We send an 8 digit code to it. No password needed.</p>
      </div>
      {sendError && <p className="alert" role="alert" id="email-err">{sendError}</p>}
      <button className="btn btn--primary" type="submit" disabled={sending}>{sending ? 'Sending the code' : 'Email me a code'}</button>
    </form>
  );
  const error = sendError ?? (newest === 'code' ? used?.error : undefined);
  return (
    <div className="stack">
      <p role="status">We sent a code to <strong>{email}</strong>. It works for 10 minutes, in this browser.</p>
      <form action={submitCode} className="stack" noValidate>
        <div>
          <label className="label" htmlFor="code">8 digit code</label>
          <input className="input id-code" id="code" name="code" ref={codeBox} inputMode="numeric" autoComplete="one-time-code" required
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))} aria-invalid={error ? true : undefined} aria-describedby={error ? 'code-err' : undefined} />
        </div>
        {error && <p className="alert" role="alert" id="code-err">{error}</p>}
        <button className="btn btn--primary" type="submit" disabled={checking}>{checking ? 'Checking' : 'Sign in'}</button>
      </form>
      <div className="row">
        <form action={request}>
          <input type="hidden" name="email" value={email} />
          <button className="id-link" type="submit" disabled={sending || left > 0}>{sending ? 'Sending' : left > 0 ? `Send a new code in ${left} s` : 'Send a new code'}</button>
        </form>
        <button className="id-link" type="button" onClick={() => { setStep('email'); setNewest(null); setCode(''); }}>Use another email</button>
      </div>
      <p className="hint">No email after a minute? Look in the spam folder, and check the address for a typing mistake.</p>
    </div>
  );
}
