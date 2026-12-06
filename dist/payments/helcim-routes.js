import { verifyHelcimWebhook } from "./helcim-api.js";
export async function helcimConfirm(h, raw) {
    if (raw.length > 20_000)
        return { status: 413, body: { ok: false, error: 'Too large' } };
    let b;
    try {
        b = JSON.parse(raw);
    }
    catch {
        return { status: 400, body: { ok: false, error: 'Not JSON' } };
    }
    const token = typeof b.checkoutToken === 'string' && /^[A-Za-z0-9_-]{4,200}$/.test(b.checkoutToken) ? b.checkoutToken : '';
    const id = token ? await h.idForCheckout(token) : null;
    if (!id)
        return { status: 404, body: { ok: false, error: 'This card window expired: reload the page' } };
    try {
        if (b.renew === true) {
            const i = await h.renewCheckout(id);
            return { status: 200, body: { ok: true, id: i.id, status: i.status, checkoutToken: i.clientSecret } };
        }
        const i = await h.confirmCheckout(id, b.message);
        return { status: 200, body: { ok: i.status === 'requires_capture' || i.status === 'succeeded', id: i.id, status: i.status, error: i.lastError ?? undefined } };
    }
    catch (e) {
        return { status: 400, body: { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'The card could not be confirmed' } };
    }
}
/** The intent in Stripe's event shape, for `paymentEventCalls`. */
export function intentAsEvent(i) {
    const type = i.setup ? (i.status === 'succeeded' ? 'setup_intent.succeeded' : 'setup_intent.setup_failed')
        : i.status === 'requires_capture' ? 'payment_intent.amount_capturable_updated' : i.status === 'succeeded' ? 'payment_intent.succeeded'
            : i.status === 'canceled' ? 'payment_intent.canceled' : 'payment_intent.payment_failed';
    return { type, data: { object: { id: i.id, object: i.setup ? 'setup_intent' : 'payment_intent', status: i.status, amount: i.amountCents, amount_capturable: i.amountCapturableCents,
                amount_received: i.amountReceivedCents, currency: i.currency, latest_charge: i.chargeId, customer: i.customerId, payment_method: i.paymentMethodId,
                last_payment_error: i.lastError ? { message: i.lastError, code: i.lastErrorCode } : null, metadata: i.metadata, description: null } } };
}
export async function helcimWebhook(h, raw, headers, verifierToken) {
    try {
        await verifyHelcimWebhook(raw, headers, verifierToken);
    }
    catch {
        return { ok: false, status: 400, error: 'invalid signature' };
    }
    let e;
    try {
        e = JSON.parse(raw);
    }
    catch {
        return { ok: false, status: 400, error: 'not JSON' };
    }
    const eventId = `helcim:${String(headers.id)}`;
    const txId = /^\d{1,15}$/.test(String(e.id ?? '')) ? Number(e.id) : null;
    if (String(e.type ?? '') !== 'cardTransaction' || !txId)
        return { ok: true, eventId, event: null, ignored: String(e.type ?? '') };
    const r = await h.reconcile(txId);
    if (!r.intent)
        return { ok: true, eventId, event: null, ignored: 'not a payment of this site' };
    return { ok: true, eventId, event: intentAsEvent(r.intent) };
}
