'use client';
import { useState, useTransition } from 'react';
import Link from '../ui/Link.tsx';
import { CUSTOMER_BUTTON } from './aside.ts';

export type CustomerSaid = { ok: boolean; /** what went wrong, in plain words */ message?: string; /** the page of the new lead */ url?: string };

/** One press passes the email on. After a yes the button is gone, so nobody presses twice; the database refuses a second time too. */
export function CustomerButton({ id, customer, className, note }: { id: string; customer: (id: string) => Promise<CustomerSaid>; className?: string; note?: string }) {
  const [said, setSaid] = useState<CustomerSaid | null>(null), [busy, go] = useTransition();
  const press = () => go(async () => setSaid(await customer(id).catch(() => ({ ok: false, message: 'That did not work. Check your connection and press again.' }))));
  if (said?.ok) return <p role="status" className={note}>It is a lead now and gets our usual answer.{said.url ? <> <Link href={said.url} prefetch={false}>Open</Link></> : null}</p>;
  return <>
    <button type="button" className={className} disabled={busy} onClick={press}>{busy ? 'One moment' : CUSTOMER_BUTTON}</button>
    {said ? <p role="alert" className={note}>{said.message ?? 'That did not work. Try again.'}</p> : null}
  </>;
}
