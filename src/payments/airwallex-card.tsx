'use client';
import { useEffect, useState } from 'react';
import { LOAD_AGAIN, READ_AGAIN, payWithAirwallex, seenAirwallex, type AirwallexLook } from './airwallex-browser.ts';

// The one card button behind every business's pay page (REQ-112): it opens Airwallex's form for the page's token, settles on the
// business's server, and offers one tap to load the form again when the form itself is the problem (an old page, a box that
// stayed empty, a script that did not load). The business draws the button in its own look with what this gives back.

export interface AirwallexCardState {
  busy: boolean;
  /** What went wrong, for a role="alert" line; empty: nothing. */
  message: string;
  /** The button's words. */
  label: string;
  /** The button's action: pay, or load the form again. */
  press: () => void;
}
export interface AirwallexCardOptions {
  /** The clientSecret of the open payment, from the server. Always the page's own, never one kept from before. */
  token: string;
  look: AirwallexLook;
  /** Reads the payment on the business's server and books it. */
  settle: () => Promise<{ ok: boolean; message?: string }>;
  onPaid: () => void;
  /** The button's words before and while paying. */
  pay: string;
  paying?: string;
}
export function useAirwallexCard(o: AirwallexCardOptions): AirwallexCardState {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [again, setAgain] = useState('');
  // the form's time runs from the moment the page has it, not from the tap on Pay
  useEffect(() => { seenAirwallex(o.token); }, [o.token]);
  const reload = () => { setBusy(true); (o.look.reload ?? (() => location.reload()))(); };
  async function pay() {
    setBusy(true); setMessage('');
    let r;
    try { r = await payWithAirwallex(o.token, o.look); } catch { r = { ok: false, code: 'not_loaded' as const, error: 'The card form did not load. Nothing was charged. Check your connection.' }; }
    if (!r.ok) { setBusy(false); setMessage(r.error ?? 'The card was not accepted. Try another card.'); setAgain(r.code === 'unconfirmed' ? READ_AGAIN : r.code ? LOAD_AGAIN : ''); return; }
    // the card may be charged from here on: a problem says so and the page is read again, never a second payment on this form
    const done = await o.settle().catch(() => ({ ok: false, message: 'We could not confirm the payment yet. Load the page again in a moment: you are never charged twice.' }));
    setBusy(false);
    if (done.ok) o.onPaid(); else { setMessage(done.message || 'The payment could not be confirmed.'); setAgain(READ_AGAIN); }
  }
  return { busy, message, label: busy ? (again ? 'Loading' : o.paying ?? 'Paying') : again || o.pay, press: () => (again ? reload() : void pay()) };
}
