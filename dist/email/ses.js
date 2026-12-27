// Amazon SES as the first email provider of the outbox sender (spec 9). Pure and dependency free (Web Crypto only, no
// AWS SDK).
//   - sigV4: AWS Signature Version 4, written by hand (checked against AWS's published test vectors)
//   - mimeMessage: the raw MIME email (HTML and text, Reply-To, List-Unsubscribe and List-Unsubscribe-Post, attachments);
//     SES v2's Simple content cannot carry every header we need, so the email goes as Raw content
//   - sesSend: SES v2 SendEmail (POST /v2/email/outbound-emails), its message id or a classified error
//   - emailProviderOrder: which provider the sender tries first
// SES is paid per use (about USD 0.10 per 1,000 emails), held at the business's daily cap setting.
const enc = new TextEncoder();
const hex = (b) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
export async function sha256Hex(data) {
    return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
}
async function hmac(key, data) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
// the signing key of a day, region and service (AWS docs, "Derive a signing key")
export async function signingKey(secret, date, region, service) {
    const kDate = await hmac(enc.encode('AWS4' + secret), date);
    const kRegion = await hmac(kDate, region);
    const kService = await hmac(kRegion, service);
    return hmac(kService, 'aws4_request');
}
export const signingKeyHex = async (secret, date, region, service) => hex(await signingKey(secret, date, region, service));
// RFC 3986 encoding as SigV4 wants it (every character but A-Z a-z 0-9 - _ . ~)
const uriEncode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
// The request's headers with x-amz-date and Authorization added (and x-amz-security-token with temporary keys).
// amzDate (YYYYMMDDTHHMMSSZ) is for the tests; it is now by default.
export async function sigV4(i) {
    const u = new URL(i.url);
    const amzDate = i.amzDate ?? new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const date = amzDate.slice(0, 8);
    const headers = {};
    for (const [k, v] of Object.entries(i.headers ?? {}))
        headers[k.toLowerCase()] = v;
    headers.host = u.host;
    headers['x-amz-date'] = amzDate;
    if (i.sessionToken)
        headers['x-amz-security-token'] = i.sessionToken;
    const names = Object.keys(headers).sort();
    const canonHeaders = names.map((n) => `${n}:${(headers[n] ?? '').trim().replace(/\s+/g, ' ')}\n`).join('');
    const signed = names.join(';');
    const path = u.pathname.split('/').map((s) => uriEncode(decodeURIComponent(s))).join('/') || '/';
    const query = [...u.searchParams.entries()].map(([k, v]) => [uriEncode(k), uriEncode(v)]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
        .map(([k, v]) => `${k}=${v}`).join('&');
    const canonical = [i.method.toUpperCase(), path, query, canonHeaders, signed, await sha256Hex(i.body ?? '')].join('\n');
    const scope = `${date}/${i.region}/${i.service}/aws4_request`;
    const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonical)].join('\n');
    const signature = hex(await hmac(await signingKey(i.secretAccessKey, date, i.region, i.service), toSign));
    const out = { ...(i.headers ?? {}), 'x-amz-date': amzDate };
    if (i.sessionToken)
        out['x-amz-security-token'] = i.sessionToken;
    out.authorization = `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}`;
    return out;
}
const b64utf8 = (s) => { const b = enc.encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000)
    o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
const wrap76 = (s) => s.replace(/.{1,76}/g, '$&\r\n');
// RFC 2047 for a header with characters outside ASCII
const word = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64utf8(s)}?=`);
// "Name <a@b>": the name encoded when it needs it, the address as is
const addr = (s) => { const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(s); return m ? (m[1] ? `${/^[\w .-]*$/.test(m[1]) ? m[1] : word(m[1])} <${m[2]}>` : `<${m[2]}>`) : s.trim(); };
const noBreak = (s) => s.replace(/[\r\n]+/g, ' ');
export function mimeMessage(m, opts = {}) {
    const bnd = opts.boundary ?? `al${crypto.randomUUID().replace(/-/g, '')}`;
    const head = [
        `From: ${addr(noBreak(m.from))}`, `To: ${addr(noBreak(m.to))}`,
        ...(m.reply_to ? [`Reply-To: ${addr(noBreak(m.reply_to))}`] : []),
        `Subject: ${word(noBreak(m.subject))}`, `Date: ${(opts.date ?? new Date()).toUTCString()}`, 'MIME-Version: 1.0',
        ...Object.entries(m.headers ?? {}).filter(([k]) => /^[A-Za-z0-9-]+$/.test(k)).map(([k, v]) => `${k}: ${noBreak(v)}`)
    ];
    const part = (type, body) => `Content-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64utf8(body))}`;
    const alt = `--${bnd}a\r\n${part('text/plain', m.text)}--${bnd}a\r\n${part('text/html', m.html)}--${bnd}a--\r\n`;
    const files = m.attachments ?? [];
    if (!files.length)
        return `${head.join('\r\n')}\r\nContent-Type: multipart/alternative; boundary="${bnd}a"\r\n\r\n${alt}`;
    const att = files.map((f) => {
        const name = word(noBreak(f.filename).replace(/"/g, ''));
        return `--${bnd}m\r\nContent-Type: ${f.content_type}; name="${name}"\r\nContent-Disposition: attachment; filename="${name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(f.content.replace(/\s+/g, ''))}`;
    }).join('');
    return `${head.join('\r\n')}\r\nContent-Type: multipart/mixed; boundary="${bnd}m"\r\n\r\n--${bnd}m\r\nContent-Type: multipart/alternative; boundary="${bnd}a"\r\n\r\n${alt}${att}--${bnd}m--\r\n`;
}
export function sesConfig(env) {
    const accessKeyId = (env('AWS_SES_ACCESS_KEY_ID') ?? '').trim(), secretAccessKey = (env('AWS_SES_SECRET_ACCESS_KEY') ?? '').trim();
    if (!accessKeyId || !secretAccessKey)
        return null;
    return { accessKeyId, secretAccessKey, region: (env('AWS_SES_REGION') ?? '').trim() || 'ca-central-1', configurationSet: (env('AWS_SES_CONFIGURATION_SET') ?? '').trim() || undefined };
}
export function classifySesError(status, type, message) {
    const t = `${type} ${message}`;
    if (status === 429 || /TooManyRequests|Throttl|Maximum sending rate/i.test(t))
        return 'throttle';
    if (/MessageRejected/i.test(type) && !/AccountSuspend|SendingPaused/i.test(t))
        return 'email';
    return 'account';
}
export async function sesSend(c, m, fetcher = fetch) {
    const url = `https://email.${c.region}.amazonaws.com/v2/email/outbound-emails`;
    const body = JSON.stringify({
        Content: { Raw: { Data: b64utf8(mimeMessage(m)) } },
        // the envelope: the To and From of the MIME message (Reply-To is in it too)
        FromEmailAddress: m.from, Destination: { ToAddresses: [m.to] },
        ...(c.configurationSet ? { ConfigurationSetName: c.configurationSet } : {})
    });
    try {
        const headers = await sigV4({ method: 'POST', url, region: c.region, service: 'ses', accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey,
            headers: { 'content-type': 'application/json' }, body });
        const res = await fetcher(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(20_000) });
        const j = (await res.json().catch(() => ({})));
        if (res.ok && j.MessageId)
            return { id: j.MessageId };
        const type = ((res.headers.get('x-amzn-errortype') ?? j.__type ?? '').split(':')[0] ?? '').split('#').pop() ?? '';
        const msg = (j.message ?? j.Message ?? '').slice(0, 250);
        return { error: `SES ${res.status} ${type}: ${msg}`.slice(0, 300), kind: classifySesError(res.status, type, msg) };
    }
    catch (e) {
        return { error: `SES: ${e.message}`.slice(0, 300), kind: 'account' };
    }
}
export const TRANSACTIONAL_CATEGORIES = ['transactional', 'booking', 'payment', 'account', 'staff', 'owner', 'order'];
export const MESSAGE_CATEGORIES = [...TRANSACTIONAL_CATEGORIES, 'marketing'];
export const isMessageCategory = (c) => typeof c === 'string' && MESSAGE_CATEGORIES.includes(c);
/** The stream of a category; null for a missing or unknown one. */
export const streamOf = (category) => (!isMessageCategory(category) ? null : category === 'marketing' ? 'marketing' : 'transactional');
/** The one provider every stream uses: Amazon SES (owner, Dec 5 2026: everything goes through SES, no Resend). */
export const providerFor = (_stream) => 'ses';
/** SES carries every message that has a known category. */
export const sesMaySend = (category) => streamOf(category) !== null;
export function emailProviderOrder(s) {
    if (streamOf(s.category) === null)
        return [];
    return s.sesConfigured && s.sesEnabled && s.sesLeft > 0 && !s.sesResting ? ['ses'] : [];
}
export function defineTemplates(t) {
    const out = {};
    for (const key of Object.keys(t)) {
        const stream = streamOf(t[key]?.category);
        if (!stream)
            throw new Error(`Email template "${key}" needs a category: one of ${MESSAGE_CATEGORIES.join(', ')}.`);
        out[key] = { ...t[key], key, stream, provider: providerFor(stream) };
    }
    return Object.freeze(out);
}
