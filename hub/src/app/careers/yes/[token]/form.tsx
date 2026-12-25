'use client';
import { useActionState } from 'react';
import { sayYes, type YesState } from './actions';

export function SayYes({ token, role, countries }: { token: string; role: string; countries: Array<[string, string]> }) {
  const [st, run, pending] = useActionState<YesState, FormData>(sayYes, null);
  return (
    <form action={run} className="stack" noValidate>
      <input type="hidden" name="token" value={token} />
      {countries.length > 0 && <div className="field"><label className="label" htmlFor="country">Country you live in</label>
        <select className="input" id="country" name="country" required defaultValue={countries.length === 1 ? countries[0]![0] : ''}><option value="">Choose a country</option>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>}
      {st?.error && <p className="alert" role="alert">{st.error}</p>}
      <button className="btn btn--primary" type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Sending' : `Yes, put me in ${role}`}</button>
    </form>
  );
}
