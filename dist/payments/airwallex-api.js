// Airwallex's Payment Acceptance API (https://www.airwallex.com/docs/api), called only from our server. No package: fetch,
// so it runs on the server and in tests alike. Pure apart from the fetch it is given (unit tested with a faked Airwallex:
// airwallex-fake.ts). The client id, the API key and the access token are never logged and never sent to the browser.
//   - Sign in: POST /api/v1/authentication/login with x-client-id and x-api-key gives a bearer token valid 30 minutes,
//     reused until 1 minute before its expires_at (Airwallex: do not sign in before each request).
//   - Every write carries a request_id (at most 64 characters): Airwallex answers a repeated request_id with the first
//     result, so a retried capture or refund never moves money twice.
//   - Amounts are in dollars (major units) at Airwallex, cents here.
//   - Webhooks: x-signature is the lowercase hex HMAC-SHA256 of x-timestamp (milliseconds) followed by the raw body, keyed
//     with the notification URL's secret (docs: developer-tools/webhooks/listen-for-webhook-events).
// demo is the sandbox (docs: authentication/api_access_token); Airwallex.js calls the same environment 'demo'
export const AIRWALLEX_HOSTS = { prod: 'https://api.airwallex.com', demo: 'https://api.sandbox.airwallex.com' };
export class AirwallexError extends Error {
    status;
    code;
    constructor(status, code, message) {
        super(message || `Airwallex answered ${status}`);
        this.status = status;
        this.code = code;
    }
}
/** Dollars as Airwallex takes them, from our cents. */
export const dollars = (cents) => Math.round(cents) / 100;
/** Our cents from Airwallex's dollars. */
export const cents = (amount) => Math.round(Number(amount ?? 0) * 100);
/** A request_id from one of our idempotency keys: kept as is when it fits Airwallex's 64 characters, else hashed. */
export async function requestId(ours) {
    if (/^[A-Za-z0-9_:.-]{1,64}$/.test(ours))
        return ours;
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`almash:${ours}`)));
    return `aw_${Array.from(d.slice(0, 24), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}
const enc = new TextEncoder();
async function hmacHex(secret, text) {
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
    if (a.length !== b.length)
        return false;
    let x = 0;
    for (let i = 0; i < a.length; i++)
        x |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return x === 0;
}
/** The signature Airwallex puts on a webhook (tests sign their own events with it). */
export const signAirwallexWebhook = (rawBody, timestamp, secret) => hmacHex(secret, `${timestamp}${rawBody}`);
/** Checks a webhook: the signature over the raw body, and the timestamp within 10 minutes (Airwallex retries a failed
 *  delivery with a new timestamp). Throws when either fails; returns the parsed event. */
export async function verifyAirwallexWebhook(rawBody, h, secret, nowMs = Date.now()) {
    if (!secret)
        throw new Error('No webhook secret');
    if (!h.timestamp || !h.signature || !/^\d{10,16}$/.test(h.timestamp))
        throw new Error('Missing signature headers');
    if (Math.abs(nowMs - Number(h.timestamp)) > 10 * 60_000)
        throw new Error('Stale webhook');
    const want = await hmacHex(secret, `${h.timestamp}${rawBody}`);
    if (!same(want, h.signature.trim().toLowerCase()))
        throw new Error('Bad signature');
    const e = JSON.parse(rawBody);
    if (!e || typeof e.id !== 'string' || typeof e.name !== 'string')
        throw new Error('Not an Airwallex event');
    return { ...e, data: { object: (e.data?.object ?? {}) } };
}
/** The signed-in HTTP caller, shared by the payments API and the payouts API (airwallex-payout.ts). version: the API version
 *  every call names (x-api-version); none given, the account's own default answers. */
export function airwallexHttp(c, f = fetch, now = Date.now, version) {
    const base = AIRWALLEX_HOSTS[c.env ?? 'prod'];
    let token = null;
    let signingIn = null;
    // Every call is really sent. While a page is drawn, the framework answers a repeated GET from its memory (React and Next.js
    // share equal requests), so a payment read again after it was cancelled or paid would still look open. A signal turns that off.
    const sent = (url, init) => f(url, { ...init, signal: new AbortController().signal });
    async function read(r) {
        const text = await r.text();
        try {
            return text ? JSON.parse(text) : null;
        }
        catch {
            return { message: text.slice(0, 200) };
        }
    }
    async function signIn() {
        const r = await sent(`${base}/api/v1/authentication/login`, { method: 'POST', headers: { 'x-client-id': c.clientId, 'x-api-key': c.apiKey, 'content-type': 'application/json' }, body: '{}' });
        const b = (await read(r));
        if (!r.ok || !b?.token)
            throw new AirwallexError(r.status, b?.code ?? null, b?.message ?? 'Airwallex refused the sign-in');
        const exp = Date.parse(String(b.expires_at ?? ''));
        token = { value: b.token, until: (Number.isFinite(exp) ? exp : now() + 30 * 60_000) - 60_000 };
        return b.token;
    }
    async function bearer() {
        if (token && now() < token.until)
            return token.value;
        signingIn ??= signIn().finally(() => { signingIn = null; });
        return signingIn;
    }
    async function call(method, path, body, query, retried = false) {
        const qs = query ? Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : '';
        const r = await sent(`${base}${path}${qs ? `?${qs}` : ''}`, {
            method, headers: { authorization: `Bearer ${await bearer()}`, 'content-type': 'application/json', accept: 'application/json', ...(version ? { 'x-api-version': version } : {}) },
            ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {})
        });
        if (r.status === 401 && !retried) {
            token = null;
            return call(method, path, body, query, true);
        }
        const b = await read(r);
        if (!r.ok) {
            const e = (b ?? {});
            // the field Airwallex names goes with the message: "This field is required" alone tells nobody what to fix
            throw new AirwallexError(r.status, e.code ?? null, `${e.message ?? `Airwallex answered ${r.status}`}${e.source ? ` (field: ${e.source})` : ''}`);
        }
        return b;
    }
    return { call, bearer, expiresAt: () => token?.until ?? now() };
}
export function airwallexApi(c, f = fetch, now = Date.now) {
    const { call, bearer, expiresAt } = airwallexHttp(c, f, now);
    const list = (b) => {
        const x = (b ?? {});
        return { items: Array.isArray(x.items) ? x.items : [], has_more: x.has_more === true, ...(x.page_after ? { page_after: x.page_after } : {}) };
    };
    return {
        async login() { await bearer(); return { expires_at: new Date(expiresAt()).toISOString() }; },
        createCustomer: (r) => call('POST', '/api/v1/pa/customers/create', r),
        async findCustomer(id) {
            const l = list(await call('GET', '/api/v1/pa/customers', undefined, { merchant_customer_id: id, page_size: 1 }));
            return l.items[0] ?? null;
        },
        createIntent: (r) => call('POST', '/api/v1/pa/payment_intents/create', r),
        intent: (id) => call('GET', `/api/v1/pa/payment_intents/${encodeURIComponent(id)}`),
        intents: async (q) => list(await call('GET', '/api/v1/pa/payment_intents', undefined, q)),
        confirm: (id, r) => call('POST', `/api/v1/pa/payment_intents/${encodeURIComponent(id)}/confirm`, r),
        capture: (id, r) => call('POST', `/api/v1/pa/payment_intents/${encodeURIComponent(id)}/capture`, r),
        cancel: (id, r) => call('POST', `/api/v1/pa/payment_intents/${encodeURIComponent(id)}/cancel`, r),
        refund: (r) => call('POST', '/api/v1/pa/refunds/create', r),
        refunds: async (q) => list(await call('GET', '/api/v1/pa/refunds', undefined, q)),
        disputes: async (q) => list(await call('GET', '/api/v1/pa/payment_disputes', undefined, q)),
        createPaymentLink: (r) => call('POST', '/api/v1/pa/payment_links/create', r),
        paymentLink: (id) => call('GET', `/api/v1/pa/payment_links/${encodeURIComponent(id)}`),
        paymentLinks: async (q) => list(await call('GET', '/api/v1/pa/payment_links', undefined, q)),
        deactivatePaymentLink: (id) => call('POST', `/api/v1/pa/payment_links/${encodeURIComponent(id)}/deactivate`, {}),
        settlements: async (q) => list(await call('GET', '/api/v1/pa/financial/settlements', undefined, q)),
        settlementRecords: async (q) => list(await call('GET', '/api/v1/pa/settlement_records', undefined, q))
    };
}
