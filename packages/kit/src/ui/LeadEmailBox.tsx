'use client';
import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

// Write to a lead from the site, in place of a mailto link (REQ-112, reference platform REQ-1280). The address is a button; it opens a
// subject and a message, and the email goes out in the brand's own look. What was typed stays when the send is refused.
// Styles: @almash/kit/ui/lead-email.css. `send` is the brand's server action (kit email, sendLeadEmail).
// `add` is the brand's server action for app.lead_email_add: a lead who left no address (somebody who called) gets a field for it here.
export function LeadEmailBox({ to, add, ...rest }: { to: string | null | undefined; add?: (email: string) => Promise<{ ok: boolean; message: string }>; send: (v: { subject: string; body: string }) => Promise<{ ok: boolean; message: string }>; subject?: string; signature?: string }) {
  return to ? <Write to={to} {...rest} /> : add ? <AddEmail add={add} /> : null;
}

function AddEmail({ add }: { add: (email: string) => Promise<{ ok: boolean; message: string }> }) {
  const id = useId(), router = useRouter(), [email, setEmail] = useState(''), [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null), [busy, go] = useTransition();
  const submit = () => go(async () => {
    if (!email.trim()) return setSaid({ ok: false, message: 'Type their email address first.' });
    const r = await add(email).catch(() => ({ ok: false, message: 'The address was not saved. Check your connection and save it again.' }));
    setSaid(r);
    if (r.ok) router.refresh();
  });
  return (
    <form className="lem lem__box" noValidate data-testid="lead-email-add" onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }}>
      <label htmlFor={`${id}-e`}>Their email address</label>
      <input id={`${id}-e`} type="email" inputMode="email" autoComplete="off" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" className="lem__send" disabled={busy}>{busy ? 'Saving' : 'Save email address'}</button>
      {said && <p role={said.ok ? 'status' : 'alert'} className={said.ok ? 'lem__ok' : 'lem__bad'}>{said.message}</p>}
    </form>
  );
}

function Write({ to, send, subject: start = '', signature }: { to: string; send: (v: { subject: string; body: string }) => Promise<{ ok: boolean; message: string }>; subject?: string;
  /** the first name the email is signed with, shown under the message */ signature?: string }) {
  const id = useId(), router = useRouter(), [open, setOpen] = useState(false), [subject, setSubject] = useState(start), [body, setBody] = useState(''), [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null), [busy, go] = useTransition();
  const missing = [!subject.trim() && 'a subject', body.trim().length < 2 && 'a message'].filter(Boolean).join(' and ');
  const submit = () => go(async () => {
    if (missing) return setSaid({ ok: false, message: `Write ${missing} first.` });
    const r = await send({ subject, body }).catch(() => ({ ok: false, message: 'The email was not sent. Check your connection and send it again.' }));
    setSaid(r);
    if (r.ok) { setBody(''); setSubject(start); setOpen(false); router.refresh(); }
  });
  return (
    <div className="lem" data-testid="lead-email">
      <button type="button" className="lem__to" aria-expanded={open} aria-controls={`${id}-box`} onClick={() => { setOpen(!open); setSaid(null); }}>{open ? 'Close' : `Email ${to}`}</button>
      {open && (
        <form id={`${id}-box`} className="lem__box" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }}>
          <label htmlFor={`${id}-s`}>Subject</label>
          <input id={`${id}-s`} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} autoFocus />
          <label htmlFor={`${id}-b`}>Message to {to}</label>
          <textarea id={`${id}-b`} value={body} rows={7} maxLength={20000} onChange={(e) => setBody(e.target.value)} />
          {signature && <p className="lem__sign">Signed: {signature}</p>}
          <button type="submit" className="lem__send" disabled={busy}>{busy ? 'Sending' : 'Send email'}</button>
        </form>
      )}
      {said && <p role={said.ok ? 'status' : 'alert'} className={said.ok ? 'lem__ok' : 'lem__bad'}>{said.message}</p>}
    </div>
  );
}
