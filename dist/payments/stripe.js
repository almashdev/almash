import { signTimestamped, verifyTimestamped } from "../security/webhook.js";
const form = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
async function call(c, path, body, idem, fetcher) {
    const r = await fetcher(`${c.baseUrl ?? 'https://api.stripe.com'}${path}`, {
        method: 'POST', headers: { authorization: `Bearer ${c.secretKey}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': idem }, body: form(body)
    });
    const j = (await r.json().catch(() => ({})));
    return r.ok ? { ok: true, data: j } : { ok: false, error: j.error?.message ?? `stripe answered ${r.status}`, status: r.status };
}
export const checkoutSession = (c, i, fetcher = fetch) => {
    if (!Number.isInteger(i.amountCents) || i.amountCents <= 0)
        return Promise.resolve({ ok: false, error: 'The amount must be a positive whole number of cents.', status: 400 });
    return call(c, '/v1/checkout/sessions', {
        mode: 'payment', 'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': i.currency ?? 'cad',
        'line_items[0][price_data][unit_amount]': i.amountCents, 'line_items[0][price_data][product_data][name]': i.name,
        success_url: i.successUrl, cancel_url: i.cancelUrl, client_reference_id: i.reference, customer_email: i.email
    }, `checkout:${i.reference}`, fetcher);
};
export const refund = (c, paymentIntent, amountCents, idem, fetcher = fetch) => call(c, '/v1/refunds', { payment_intent: paymentIntent, amount: amountCents }, `refund:${idem}`, fetcher);
/** Verify then parse. Never parse before verifying. */
export function readWebhook(c, rawBody, header, now) {
    const v = verifyTimestamped({ secret: c.webhookSecret, header, rawBody, now });
    if (!v.ok)
        return v;
    try {
        const event = JSON.parse(rawBody);
        return event?.id && event.type ? { ok: true, event } : { ok: false, reason: 'bad_json' };
    }
    catch {
        return { ok: false, reason: 'bad_json' };
    }
}
export const signTestWebhook = signTimestamped;
/** Events seen before are skipped: keep ids in a table with a unique key and call this with the insert result. */
export const firstTime = (inserted) => inserted;
export class FakeStripe {
    sessions = [];
    async checkout(i) { this.sessions.push(i); return { ok: true, data: { id: `cs_fake_${this.sessions.length}`, url: `https://pay.example.test/cs_fake_${this.sessions.length}` } }; }
}
