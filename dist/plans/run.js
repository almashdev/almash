import { chargeCardOnFile, ensureCustomer } from "../payments/flows.js";
import { linkTokenHash, newLinkToken } from "../payments/paylink.js";
/** The kit's own charger: the card on file through the brand's payments adapter. */
export const planCharge = (p, db) => (d) => chargeCardOnFile(p, db, { reference: d.reference, partyId: d.party_id, card: { customerId: d.customer_id, paymentMethodId: d.method_id }, parts: [{ part: 'plan', openCents: d.amount_cents }], description: d.title, chargeKey: d.charge_key });
/** The tick's plans step. Safe to run twice at once and after a crash at any point. With no `charge` (cards are off) plans still
 *  end and lost answers still settle, and nothing is claimed. */
export async function renewDue(db, o) {
    const swept = await db.rpc('plan_sweep');
    const out = { ended: swept.ended, settled: swept.settled, paid: 0, refused: 0, unknown: 0 };
    if (!o.charge)
        return out;
    // one at a time: a claim lasts 10 minutes, so a slow provider never holds a queue of claimed renewals
    for (let n = 0; n < (o.limit ?? 50); n++) {
        const d = (await db.rpc('plan_renew_claim', { p_limit: 1 }))[0];
        if (!d)
            break;
        let a;
        try {
            a = await o.charge(d);
        }
        catch (e) {
            a = { ok: false, reason: 'error', message: (e instanceof Error ? e.message : String(e)).slice(0, 300) };
        }
        const r = await db.rpc('plan_renew_result', { p: { charge_id: d.charge_id, attempt: d.attempt, reason: a.ok ? null : a.reason, error: a.ok ? null : a.message } });
        if (r.result === 'paid')
            out.paid++;
        else if (r.result === 'refused')
            out.refused++;
        else
            out.unknown++;
    }
    return out;
}
/** Start a paid plan (or pay an overdue month with another card). `token` opens the brand's pay page for 30 minutes, the page every
 *  other pay link uses: it calls settlePayLink, then `planPaid(reference)`. Paid already: no token. A refusal throws in plain words. */
export async function startPlanPurchase(p, db, i) {
    const token = newLinkToken();
    const b = await db.rpc('plan_start', { p: { subject: i.subject, plan: i.plan, party_id: i.party.id, email: i.party.email, name: i.party.name, token_sha256: await linkTokenHash(token) } });
    if (b.paid)
        return { paid: true };
    const customerId = await ensureCustomer(p, db, i.party, b.customer_id);
    const intent = await p.createIntent({ amountCents: b.amount_cents, currency: b.currency, customerId, capture: 'manual', saveCard: true, description: `${i.brand}: ${b.title}`.slice(0, 200),
        metadata: { reference: b.reference, payment_request_id: b.payreq_id, purpose: 'link_charge' }, idempotencyKey: `payreq:${b.payreq_id}` });
    await db.rpc('payreq_attach', { p_id: b.payreq_id, p_intent: intent.id });
    return { paid: false, token, reference: b.reference };
}
/** After a pay link settled, from the page and from the webhook: turns the plan on when the reference is a plan's. Safe to repeat;
 *  the tick does the same for an answer that was lost. */
export async function planPaid(db, reference) {
    if (!/^PLAN-[0-9]+$/.test(reference))
        return false;
    return (await db.rpc('plan_settle', { p_number: reference })).paid;
}
