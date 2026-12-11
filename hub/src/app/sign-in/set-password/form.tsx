'use client';
import { useActionState } from 'react';
import { setPasswordAction, type SetPasswordState } from '../set-password-actions';

export function SetPasswordForm({ token }: { token: string }) {
  const [st, run, pending] = useActionState<SetPasswordState, FormData>(setPasswordAction, null);
  return (
    <form action={run} className="stack" noValidate>
      <input type="hidden" name="token" value={token} />
      <div className="field"><label className="label" htmlFor="password">New password</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={12} required /></div>
      <div className="field"><label className="label" htmlFor="again">Type it again</label><input className="input" id="again" name="again" type="password" autoComplete="new-password" minLength={12} required /></div>
      {st?.error && <p className="alert" role="alert">{st.error}</p>}
      <button className="btn btn--primary" type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Saving' : 'Set password'}</button>
    </form>
  );
}
