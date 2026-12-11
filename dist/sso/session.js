import { b64uToBytes, b64uToText, bytesToB64u, textToB64u } from "./jwt.js";
import { constantTimeEqual } from "./verify.js";
export const SESSION_LIFETIME_S = 12 * 3600;
export const CHECK_EVERY_S = 5 * 60;
export const HUB_GRACE_S = 30 * 60;
export const STEP_UP_WITHIN_S = 15 * 60;
/** The hub role of the App Review demo login: a fictional dataset in one brand, never real data or money. */
export const DEMO_ROLE = 'demo_reviewer';
export const cookieName = (slug) => `__Host-${slug.replace(/[^a-z0-9]/gi, '')}_staff`;
async function hmacKey(secret) {
    if (!secret || secret.length < 32)
        throw new Error('session secret must be at least 32 characters');
    return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function seal(session, secret) {
    const body = textToB64u(JSON.stringify(session));
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(body)));
    return `${body}.${bytesToB64u(sig)}`;
}
/** The session in a cookie value, or null when the signature fails, it has expired or it cannot be read. */
export async function open(value, secret, nowS = Math.floor(Date.now() / 1000)) {
    if (!value)
        return null;
    const [body, sig, extra] = value.split('.');
    if (!body || !sig || extra !== undefined)
        return null;
    try {
        const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64uToBytes(sig), new TextEncoder().encode(body));
        if (!ok)
            return null;
        const s = JSON.parse(b64uToText(body));
        if (typeof s.sid !== 'string' || typeof s.staff_id !== 'string' || typeof s.role !== 'string' || typeof s.exp !== 'number' || s.exp <= nowS)
            return null;
        return { ...s, functions: Array.isArray(s.functions) ? s.functions : [] };
    }
    catch {
        return null;
    }
}
export function newSession(a, nowS = Math.floor(Date.now() / 1000)) {
    return { sid: a.sid, staff_id: a.sub, role: a.role, functions: a.functions, aal: a.aal, sfa: a.sfa, mv: a.mv, checked_at: nowS, exp: nowS + SESSION_LIFETIME_S };
}
export function setCookieHeader(slug, value, maxAge = SESSION_LIFETIME_S) {
    return `${cookieName(slug)}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookieHeader = (slug) => `${cookieName(slug)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
/** `hubReachable` is the outcome of the latest check attempt (undefined: none was needed yet). */
export function standing(s, revoked, nowS = Math.floor(Date.now() / 1000), hubReachable) {
    if (revoked)
        return { state: 'ended', why: 'revoked' };
    if (s.exp <= nowS)
        return { state: 'ended', why: 'expired' };
    const sinceCheck = nowS - s.checked_at;
    if (hubReachable === false)
        return sinceCheck > HUB_GRACE_S ? { state: 'ended', why: 'hub_silent' } : { state: 'grace' };
    return sinceCheck >= CHECK_EVERY_S ? { state: 'check' } : { state: 'ok' };
}
/** Applies a hub check: inactive ends the session (null); a changed mv replaces the role. */
export function applyCheck(s, r, nowS = Math.floor(Date.now() / 1000)) {
    if (!r.active)
        return null;
    const changed = typeof r.mv === 'number' && r.mv !== s.mv;
    return { ...s, checked_at: nowS, sfa: typeof r.sfa === 'number' ? r.sfa : s.sfa,
        ...(changed ? { role: r.role ?? s.role, functions: r.functions ?? s.functions, mv: r.mv } : {}) };
}
/** A call tagged "money": never for the demo role; refused while the hub is unreachable, and needs a second factor within the last 15 minutes. */
export function moneyAllowed(s, st, nowS = Math.floor(Date.now() / 1000)) {
    if (s.role === DEMO_ROLE)
        return { allowed: false, reason: 'demo' };
    if (st.state === 'grace')
        return { allowed: false, reason: 'hub_unavailable' };
    if (nowS - s.sfa > STEP_UP_WITHIN_S)
        return { allowed: false, reason: 'step_up' };
    return { allowed: true };
}
export const HUB_UNAVAILABLE_MESSAGE = 'Sign-in service is unavailable; try again shortly.';
export { constantTimeEqual };
