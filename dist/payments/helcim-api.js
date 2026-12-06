// Helcim's API (https://devdocs.helcim.com), called only from the server with the api-token header: HelcimPay.js
// checkout sessions, the Payment API (purchase, preauth, capture, refund, reverse), card transactions and customers.
// No package: plain fetch. Pure apart from the fetch it is given (unit tested with a faked Helcim: helcim-fake.ts). The
// token is never logged and never sent to the browser. Ported from the reference platform (release 50).
export const HELCIM_API = 'https://api.helcim.com/v2';
export class HelcimError extends Error {
    status;
    errors;
    constructor(status, errors) {
        super(errors.length ? errors.join('; ') : `Helcim answered ${status}`);
        this.status = status;
        this.errors = errors;
    }
}
/** Dollars as Helcim takes them, from our cents: two decimals at most. */
export const dollars = (cents) => Math.round(cents) / 100;
/** Our cents from Helcim's dollars. */
export const cents = (amount) => Math.round(Number(amount ?? 0) * 100);
/** Helcim's idempotency key: 25 to 36 characters of letters, digits, - and _, kept by Helcim for 5 minutes. Ours
 *  (capture:hc_..., refund:...) are hashed to 32 hex characters, so the same call always sends the same key. */
export async function helcimKey(ours) {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`almash:${ours}`)));
    return Array.from(d.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}
function errorsOf(body) {
    const b = body;
    if (!b)
        return [];
    if (Array.isArray(b.errors))
        return b.errors.map(String);
    if (b.errors && typeof b.errors === 'object')
        return Object.entries(b.errors).map(([k, v]) => `${k}: ${String(v)}`);
    if (typeof b.errors === 'string')
        return [b.errors];
    if (typeof b.message === 'string')
        return [b.message];
    return [];
}
export function helcimApi(token, f = fetch) {
    if (!token)
        throw new Error('Missing HELCIM_API_TOKEN');
    async function call(method, path, body, idempotencyKey, query) {
        const q = query && Object.keys(query).length ? `?${new URLSearchParams(query).toString()}` : '';
        const headers = { accept: 'application/json', 'api-token': token };
        if (body)
            headers['content-type'] = 'application/json';
        if (idempotencyKey)
            headers['idempotency-key'] = await helcimKey(idempotencyKey);
        const res = await f(`${HELCIM_API}${path}${q}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
        const text = await res.text();
        let parsed = null;
        try {
            parsed = text ? JSON.parse(text) : null;
        }
        catch {
            parsed = null;
        }
        if (!res.ok)
            throw new HelcimError(res.status, errorsOf(parsed));
        // a payment Helcim declined comes back as a transaction with status DECLINED (or as errors): both are kept for the caller
        return parsed;
    }
    const pay = (path) => (r, key) => call('POST', path, r, key);
    return {
        initialize: (r) => call('POST', '/helcim-pay/initialize', { language: 'en', paymentMethod: 'cc', confirmationScreen: false, ...r }),
        purchase: pay('/payment/purchase'),
        preauth: pay('/payment/preauth'),
        capture: (r, key) => call('POST', '/payment/capture', r, key),
        refund: (r, key) => call('POST', '/payment/refund', r, key),
        reverse: (r, key) => call('POST', '/payment/reverse', r, key),
        transaction: (id) => call('GET', `/card-transactions/${encodeURIComponent(String(id))}`),
        async transactions(q) {
            const query = {};
            for (const [k, v] of Object.entries(q))
                if (v !== undefined && v !== null && v !== '')
                    query[k] = String(v);
            const out = await call('GET', '/card-transactions', undefined, undefined, query);
            return Array.isArray(out) ? out : [];
        },
        createCustomer: (r) => call('POST', '/customers', r),
        connectionTest: () => call('GET', '/connection-test')
    };
}
// ---------------------------------------------------------------- signatures
const enc = new TextEncoder();
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
function same(a, b) {
    if (a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
/** The raw text of one top-level member of a JSON object (its value exactly as sent), or null. */
export function rawMember(json, name) {
    const key = `"${name}"`;
    let i = 0, depth = 0, inStr = false;
    for (; i < json.length; i++) {
        const c = json[i];
        if (inStr) {
            if (c === '\\')
                i++;
            else if (c === '"')
                inStr = false;
            continue;
        }
        if (c === '"') {
            if (depth === 1 && json.startsWith(key, i)) {
                let j = i + key.length;
                while (/\s/.test(json[j] ?? ''))
                    j++;
                if (json[j] !== ':') {
                    inStr = true;
                    continue;
                }
                j++;
                while (/\s/.test(json[j] ?? ''))
                    j++;
                const start = j;
                let d = 0, s = false;
                for (; j < json.length; j++) {
                    const ch = json[j];
                    if (s) {
                        if (ch === '\\')
                            j++;
                        else if (ch === '"')
                            s = false;
                        continue;
                    }
                    if (ch === '"')
                        s = true;
                    else if (ch === '{' || ch === '[')
                        d++;
                    else if (ch === '}' || ch === ']') {
                        if (d === 0)
                            break;
                        d--;
                        if (d === 0) {
                            j++;
                            break;
                        }
                    }
                    else if (ch === ',' && d === 0)
                        break;
                }
                return json.slice(start, j).trim();
            }
            inStr = true;
            continue;
        }
        if (c === '{' || c === '[')
            depth++;
        else if (c === '}' || c === ']')
            depth--;
    }
    return null;
}
/** JSON without the whitespace between tokens (the text inside strings is kept). */
export function compactJson(raw) {
    let out = '', s = false;
    for (let i = 0; i < raw.length; i++) {
        const c = raw[i];
        if (s) {
            out += c;
            if (c === '\\') {
                out += raw[++i] ?? '';
            }
            else if (c === '"')
                s = false;
            continue;
        }
        if (c === '"') {
            s = true;
            out += c;
            continue;
        }
        if (!/\s/.test(c))
            out += c;
    }
    return out;
}
const asciiJson = (v) => JSON.stringify(v).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
export async function sha256Hex(s) {
    return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}
/** HelcimPay.js: the transaction the modal reports is Helcim's only if sha256(JSON of its data + the session's secret
 *  token) is the hash sent with it (devdocs, Validate a HelcimPay.js Payment). The data is hashed as Helcim serialized it:
 *  the raw text when we have it, else compact JSON with non-ASCII characters escaped (Helcim's PHP and Python examples),
 *  with and without escaped slashes. */
export async function verifyCheckoutHash(message, secretToken) {
    if (!secretToken)
        return null;
    let text = typeof message === 'string' ? message : null;
    let obj = null;
    try {
        obj = (typeof message === 'string' ? JSON.parse(message) : message);
    }
    catch {
        return null;
    }
    if (!obj || typeof obj !== 'object' || !obj.data || typeof obj.hash !== 'string')
        return null;
    // a message whose data came as a JSON string
    let data = obj.data;
    if (typeof obj.data === 'string') {
        text = null;
        try {
            data = JSON.parse(obj.data);
        }
        catch {
            return null;
        }
    }
    const candidates = new Set();
    if (typeof obj.data === 'string')
        candidates.add(compactJson(obj.data));
    if (text) {
        const raw = rawMember(text, 'data');
        if (raw)
            candidates.add(compactJson(raw));
    }
    candidates.add(JSON.stringify(data));
    candidates.add(asciiJson(data));
    candidates.add(asciiJson(data).replace(/\//g, '\\/'));
    const want = obj.hash.toLowerCase();
    for (const c of candidates)
        if (same(await sha256Hex(c + secretToken), want))
            return { data };
    return null;
}
function b64decode(s) {
    const bin = atob(s.replace(/^whsec_/, ''));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function b64encode(b) {
    let s = '';
    for (const x of new Uint8Array(b))
        s += String.fromCharCode(x);
    return btoa(s);
}
async function hmacB64(keyBytes, message) {
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return b64encode(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}
/** Helcim's webhook signature (devdocs, Webhooks): HMAC-SHA256 of "webhook-id.webhook-timestamp.body" keyed with the
 *  base64-decoded verifier token, base64; the webhook-signature header holds one or more "v1,<base64>" separated by
 *  spaces. Events older or newer than the tolerance are refused (a replay). Throws when it does not match. */
export async function verifyHelcimWebhook(rawBody, h, verifierToken, nowSeconds = Math.floor(Date.now() / 1000), toleranceSeconds = 300) {
    if (!verifierToken)
        throw new Error('No webhook verifier token configured');
    if (!h.id || !h.timestamp || !h.signature)
        throw new Error('Missing webhook signature headers');
    const t = Number(h.timestamp);
    if (!Number.isFinite(t))
        throw new Error('Malformed webhook timestamp');
    if (Math.abs(nowSeconds - t) > toleranceSeconds)
        throw new Error('Webhook timestamp outside the tolerance');
    let key;
    try {
        key = b64decode(verifierToken);
    }
    catch {
        throw new Error('The verifier token is not base64');
    }
    const want = await hmacB64(key, `${h.id}.${h.timestamp}.${rawBody}`);
    const sigs = h.signature.split(' ').map((p) => p.split(',')).filter((p) => p.length === 2).map((p) => p[1]);
    if (!sigs.some((s) => same(s, want)))
        throw new Error('Signature does not match');
}
/** For tests and the fake: the headers Helcim would send for this body. */
export async function signHelcimWebhook(rawBody, verifierToken, id = `msg_${Date.now()}`, t = Math.floor(Date.now() / 1000)) {
    return { id, timestamp: String(t), signature: `v1,${await hmacB64(b64decode(verifierToken), `${id}.${t}.${rawBody}`)}` };
}
