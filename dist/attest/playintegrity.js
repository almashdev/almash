import { createSign } from 'node:crypto';
export function checkVerdict(v, o) {
    const now = o.now ?? Date.now();
    if (v.requestDetails?.requestPackageName !== o.packageName)
        return { ok: false, code: 'package' };
    if (v.requestDetails?.requestHash !== o.requestHash)
        return { ok: false, code: 'request_hash' };
    const t = Number(v.requestDetails?.timestampMillis);
    if (!Number.isFinite(t) || now - t > (o.maxAgeMs ?? 120_000) || t - now > 60_000)
        return { ok: false, code: 'stale' };
    if (v.appIntegrity?.appRecognitionVerdict !== 'PLAY_RECOGNIZED')
        return { ok: false, code: 'app' };
    if (o.certDigests?.length && !(v.appIntegrity.certificateSha256Digest ?? []).some((d) => o.certDigests.includes(d)))
        return { ok: false, code: 'certificate' };
    if (!(v.deviceIntegrity?.deviceRecognitionVerdict ?? []).includes('MEETS_DEVICE_INTEGRITY'))
        return { ok: false, code: 'device' };
    return { ok: true };
}
const b64u = (b) => Buffer.from(b).toString('base64url');
/** A short lived OAuth access token for the service account (JWT bearer grant). */
export async function accessToken(sa, f = fetch, nowMs = Date.now()) {
    const iat = Math.floor(nowMs / 1000);
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const body = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3000 }));
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key);
    const r = await f('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${b64u(sig)}` }) });
    const j = (await r.json());
    if (!r.ok || !j.access_token)
        throw new Error('play integrity: no access token');
    return j.access_token;
}
/** Ask Google to decode an integrity token into its verdict. */
export async function decodeToken(token, o) {
    const f = o.fetch ?? fetch;
    const at = await accessToken(o.serviceAccount, f);
    const r = await f(`https://playintegrity.googleapis.com/v1/${encodeURIComponent(o.packageName)}:decodeIntegrityToken`, { method: 'POST', headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' }, body: JSON.stringify({ integrity_token: token }) });
    const j = (await r.json());
    if (!r.ok || !j.tokenPayloadExternal)
        throw new Error('play integrity: decode failed');
    return j.tokenPayloadExternal;
}
