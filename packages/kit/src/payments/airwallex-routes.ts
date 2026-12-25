import type { Intent } from './adapter.ts';
import { refundOf, type AirwallexAdapter } from './airwallex.ts';
import { verifyAirwallexWebhook, type AirwallexApi } from './airwallex-api.ts';

/** What a route handler answers: the HTTP status and the JSON body. */
export interface RouteAnswer { status: number; body: Record<string, unknown> }

/** The intent in Stripe's event shape, for `paymentEventCalls`. */
export function intentAsEvent(i: Intent): { type: string; data: { object: Record<string, unknown> } } {
  const type = i.setup ? (i.status === 'succeeded' ? 'setup_intent.succeeded' : 'setup_intent.setup_failed')
    : i.status === 'requires_capture' ? 'payment_intent.amount_capturable_updated' : i.status === 'succeeded' ? 'payment_intent.succeeded'
    : i.status === 'canceled' ? 'payment_intent.canceled' : 'payment_intent.payment_failed';
  return { type, data: { object: { id: i.id, object: i.setup ? 'setup_intent' : 'payment_intent', status: i.status, amount: i.amountCents, amount_capturable: i.amountCapturableCents,
    amount_received: i.amountReceivedCents, currency: i.currency, latest_charge: i.chargeId, customer: i.customerId, payment_method: i.paymentMethodId,
    last_payment_error: i.lastError ? { message: i.lastError, code: i.lastErrorCode } : null, metadata: i.metadata, description: null } } };
}

// The two Airwallex routes every business mounts, as pure handlers over the adapter (REQ-064, ported from CarmaCars REQ-741):
//   POST /api/payments/airwallex/confirm  what the Drop-in element reported in the browser (airwallex-browser.ts). Nothing
//        is trusted from the browser: the payment is read again from Airwallex before it is held or paid. Calling it again
//        for a settled payment returns it unchanged.
//   POST /api/webhooks/airwallex          the signature is checked on the raw body (x-timestamp, x-signature, HMAC-SHA256 with
//        the notification URL's secret, 10-minute tolerance), then the payment is read from Airwallex, never taken from the
//        event body. The answer is a Stripe-shaped event, so the business runs it through the same `paymentEventCalls`.
//        Refund and dispute events come back as `other`: the business runs them through `airwallexRecordCalls`, once each.
// The business's route checks its own same-origin guard and rate limit first, then calls these.

export async function airwallexConfirm(a: AirwallexAdapter, raw: string): Promise<RouteAnswer> {
  if (raw.length > 20_000) return { status: 413, body: { ok: false, error: 'Too large' } };
  let b: { intent?: unknown };
  try { b = JSON.parse(raw) as typeof b; } catch { return { status: 400, body: { ok: false, error: 'Not JSON' } }; }
  const id = typeof b.intent === 'string' && /^int_[A-Za-z0-9_-]{1,100}$/.test(b.intent) ? b.intent : '';
  if (!id) return { status: 400, body: { ok: false, error: 'No payment given' } };
  try {
    const i = await a.retrieveIntent(id);
    return { status: 200, body: { ok: i.status === 'requires_capture' || i.status === 'succeeded', id: i.id, status: i.status, error: i.lastError ?? undefined } };
  } catch (e) {
    return { status: 400, body: { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'The card could not be confirmed' } };
  }
}

export type AirwallexWebhook =
  | { ok: false; status: number; error: string }
  | { ok: true; eventId: string; event: ReturnType<typeof intentAsEvent> | null; other?: { name: string; object: Record<string, unknown> }; ignored?: string };

const INTENT_EVENTS = /^payment_intent\.(succeeded|cancelled|requires_capture|requires_payment_method|requires_customer_action)$/;

export async function airwallexWebhook(a: AirwallexAdapter, raw: string, headers: { timestamp: string | null; signature: string | null }, secret: string): Promise<AirwallexWebhook> {
  let ev;
  try { ev = await verifyAirwallexWebhook(raw, headers, secret); } catch { return { ok: false, status: 400, error: 'invalid signature' }; }
  const eventId = `airwallex:${ev.id}`;
  const obj = ev.data.object;
  // refund and dispute events carry only the event name and the object id: the business reads the object again from Airwallex (api.refunds, api.disputes) before it records anything
  if (/^(payment_attempt|refund|payment_dispute)\./.test(ev.name)) return { ok: true, eventId, event: null, other: { name: ev.name, object: { id: typeof obj.id === 'string' ? obj.id : null, payment_intent_id: typeof obj.payment_intent_id === 'string' ? obj.payment_intent_id : null } } };
  if (!INTENT_EVENTS.test(ev.name)) return { ok: true, eventId, event: null, ignored: ev.name };
  const id = typeof obj.id === 'string' ? obj.id : '';
  if (!id) return { ok: true, eventId, event: null, ignored: 'no payment id' };
  let i: Intent;
  try { i = (await a.lookup(id)).intent; } catch (e) {
    // a Stripe or old Helcim id is not ours to settle; any other failure answers 500 on purpose so Airwallex retries
    if (/^(pi|seti|ch|hc)_/.test(id)) return { ok: true, eventId, event: null, ignored: 'not an Airwallex payment' };
    throw e;
  }
  if (!Object.keys(i.metadata).length) return { ok: true, eventId, event: null, ignored: 'not a payment of this site' };
  // a payment still waiting on the person or the bank is not a failure: nothing to settle yet
  if (i.status === 'requires_action' || i.status === 'processing' || i.status === 'requires_confirmation') return { ok: true, eventId, event: null, ignored: `still ${i.status}` };
  return { ok: true, eventId, event: intentAsEvent(i) };
}

/** The database call for a refund or dispute event (`other` of `airwallexWebhook`), claimed once like every other event. The
 *  event carries only a name and an id, so the object is read again from Airwallex: a refund made in its dashboard, one the
 *  bank refuses days later, and every dispute are recorded as they are now. Another event answers no call. An object that
 *  cannot be found throws: answer 500, so Airwallex sends it again. */
export async function airwallexRecordCalls(api: Pick<AirwallexApi, 'refunds' | 'disputes'>, other: { name: string; object: Record<string, unknown> }): Promise<Array<{ fn: 'refund_event' | 'dispute_event'; args: { p: Record<string, unknown> } }>> {
  const refund = other.name.startsWith('refund.');
  if (!refund && !other.name.startsWith('payment_dispute.')) return [];
  const { id, payment_intent_id: of } = other.object;
  if (typeof id !== 'string' || !id) throw new Error('the event names no object');
  const intent = typeof of === 'string' && of ? of : null;
  // without the payment, the last two weeks are searched
  const q = intent ? { payment_intent_id: intent } : { from_created_at: new Date(Date.now() - 14 * 86_400_000).toISOString(), to_created_at: new Date().toISOString() };
  if (refund) {
    const r = (await api.refunds({ ...q, page_size: 100 })).items.find((x) => x.id === id);
    if (!r) throw new Error('refund not found at Airwallex');
    const f = refundOf(r);
    return [{ fn: 'refund_event', args: { p: { refund_id: f.id, status: f.status, amount: f.amountCents, intent_id: r.payment_intent_id ?? intent, charge_id: null, failure_reason: f.failureReason, metadata: r.metadata ?? {} } } }];
  }
  const d = (await api.disputes({ ...q, size: 100 })).items.find((x) => x.id === id);
  if (!d) throw new Error('dispute not found at Airwallex');
  const s = String(d.status ?? d.stage ?? 'unknown').toLowerCase();
  return [{ fn: 'dispute_event', args: { p: { dispute_id: d.id, status: s === 'accepted' ? 'lost' : s, amount: d.amount === undefined ? null : Math.round(d.amount * 100), reason: d.reason?.type ?? null, intent_id: d.payment_intent_id ?? intent, charge_id: null, evidence_due_at: d.due_at ?? null } } }];
}
