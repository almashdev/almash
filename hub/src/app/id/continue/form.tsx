'use client';
import { useActionState } from 'react';
import { continueAction, type ContinueState } from '../actions';
import { Go } from '../Go';

export function ContinueForm({ fields, brand, cancel }: { fields: Record<string, string>; brand: string; cancel: string }) {
  const [st, run, pending] = useActionState<ContinueState, FormData>(continueAction, null);
  if (st?.go) return <Go href={st.go} />;
  return (
    <form action={run} className="stack">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {st?.error && <p className="alert" role="alert">{st.error}</p>}
      <button className="btn btn--primary" type="submit" disabled={pending}>{pending ? 'One moment' : `Continue to ${brand}`}</button>
      <a className="id-link" href={cancel}>No, go back to {brand}</a>
    </form>
  );
}
