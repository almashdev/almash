import { chargeCardOnFile, ensureCustomer, type PaymentsDb } from '../payments/flows.ts';
import { linkTokenHash, newLinkToken } from '../payments/paylink.ts';
import type { PaymentsAdapter } from '../payments/adapter.ts';

// The money side of plans (REQ-114), server only: the first payment by a pay link, and the renewals of the tick. The rules (one
// charge a period, the retry days, the grace) are in sql/plans.sql.tmpl; this file only carries answers between it and the provider.

/** One renewal claimed for this tick (app.plan_renew_claim). */
export interface PlanDue { charge_id: string; attempt: number; charge_key: string; reference: string; amount_cents: number; currency: string; party_id: string; customer_id: string; method_id: string; title: string }
/** What a charge came to. The database reads the payment ledger to decide; `reason` only names a refusal of the bank. */
export type ChargeAnswer = { ok: true } | { ok: false; reason: string; message: string };
/** Charges the card on file ONCE per `charge_key`: the same key again must answer about the same payment, and a payment that was taken
 *  must be in app.payment under `reference`. `planCharge` below does both. */
export type PlanCharger = (d: PlanDue) => Promise<ChargeAnswer>;

/** The kit's own charger: the card on file through the brand's payments adapter. */
export const planCharge = (p: PaymentsAdapter, db: PaymentsDb): PlanCharger => (d) =>
  chargeCardOnFile(p, db, { reference: d.reference, partyId: d.party_id, card: { customerId: d.customer_id, paymentMethodId: d.method_id }, parts: [{ part: 'plan', openCents: d.amount_cents }], description: d.title, chargeKey: d.charge_key });

export interface RenewRun { ended: number; settled: number; paid: number; refused: number; unknown: number }
/** The tick's plans step. Safe to run twice at once and after a crash at any point. With no `charge` (cards are off) plans still
 *  end and lost answers still settle, and nothing is claimed. */
export async function renewDue(db: PaymentsDb, o: { charge: PlanCharger | null; limit?: number }): Promise<RenewRun> {
  const swept = await db.rpc<{ ended: number; settled: number }>('plan_sweep');
  const out: RenewRun = { ended: swept.ended, settled: swept.settled, paid: 0, refused: 0, unknown: 0 };
  if (!o.charge) return out;
  // one at a time: a claim lasts 10 minutes, so a slow provider never holds a queue of claimed renewals
  for (let n = 0; n < (o.limit ?? 50); n++) {
    const d = (await db.rpc<PlanDue[]>('plan_renew_claim', { p_limit: 1 }))[0];
    if (!d) break;
    let a: ChargeAnswer;
    try { a = await o.charge(d); } catch (e) { a = { ok: false, reason: 'error', message: (e instanceof Error ? e.message : String(e)).slice(0, 300) }; }
    const r = await db.rpc<{ result: string }>('plan_renew_result', { p: { charge_id: d.charge_id, attempt: d.attempt, reason: a.ok ? null : a.reason, error: a.ok ? null : a.message } });
    if (r.result === 'paid') out.paid++; else if (r.result === 'refused') out.refused++; else out.unknown++;
  }
  return out;
}

export interface PlanPurchase { subject: string; plan: string; party: { id: string; email: string; name: string }; brand: string }
interface PlanStart { paid: boolean; payreq_id: string; reference: string; amount_cents: number; currency: string; title: string; customer_id: string | null }
/** Start a paid plan (or pay an overdue month with another card). `token` opens the brand's pay page for 30 minutes, the page every
 *  other pay link uses: it calls settlePayLink, then `planPaid(reference)`. Paid already: no token. A refusal throws in plain words. */
export async function startPlanPurchase(p: PaymentsAdapter, db: PaymentsDb, i: PlanPurchase): Promise<{ paid: true } | { paid: false; token: string; reference: string }> {
  const token = newLinkToken();
  const b = await db.rpc<PlanStart>('plan_start', { p: { subject: i.subject, plan: i.plan, party_id: i.party.id, email: i.party.email, name: i.party.name, token_sha256: await linkTokenHash(token) } });
  if (b.paid) return { paid: true };
  const customerId = await ensureCustomer(p, db, i.party, b.customer_id);
  const intent = await p.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: true, description: `${i.brand}: ${b.title}`.slice(0, 200),
    metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
  await db.rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
  return { paid: false, token, reference: b.reference };
}
/** After a pay link settled, from the page and from the webhook: turns the plan on when the reference is a plan's. Safe to repeat;
 *  the tick does the same for an answer that was lost. */
export async function planPaid(db: PaymentsDb, reference: string): Promise<boolean> {
  if (!/^PLAN-[0-9]+$/.test(reference)) return false;
  return (await db.rpc<{ paid: boolean }>('plan_settle', { p_number: reference })).paid;
}
