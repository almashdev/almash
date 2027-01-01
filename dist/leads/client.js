import { GATE_DAYS, GATE_OFF, browserMark, gateWords } from "./model.js";
let opts = { brand: '' };
export const setupLeads = (o) => { opts = o; };
export const leadsOptions = () => ({ brand: opts.brand, endpoint: opts.endpoint ?? '/api/leads', rules: opts.rules ?? GATE_OFF, signIn: opts.signIn ?? '/sign-in', privacy: opts.privacy ?? '/privacy', allowed: opts.allowed ?? (() => true), words: gateWords(opts.brand, opts.words) });
const MARK = 'kit.lead.mark', PASS = 'kit_box', SKIP = 'kit.lead.skip';
let memory = '';
/** One random mark for this browser: one row for each form and visitor needs it. */
export function mark() {
    try {
        const have = browserMark(localStorage.getItem(MARK));
        if (have)
            return have;
        const v = crypto.randomUUID();
        localStorage.setItem(MARK, v);
        return v;
    }
    catch {
        return (memory ||= crypto.randomUUID());
    }
}
/** Has this browser a mark already? */
export function marked() { try {
    return !!memory || !!localStorage.getItem(MARK);
}
catch {
    return !!memory;
} }
/** May what is typed here be saved before it is sent? Not with Global Privacy Control, and not when the visitor chose the least. */
export const mayCapture = () => navigator.globalPrivacyControl !== true && leadsOptions().allowed();
export const post = (body) => fetch(leadsOptions().endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', keepalive: true, body: JSON.stringify({ mark: mark(), page: location.pathname, ...body }) });
export const count = (e, kind) => { void post({ op: 'count', e, kind }).catch(() => undefined); };
/** Gave a number (90 days, a cookie with no number in it) or skipped the box (until the browser closes). */
export function passed() {
    try {
        if (document.cookie.split('; ').includes(`${PASS}=1`))
            return true;
    }
    catch { /* cookies blocked */ }
    try {
        return sessionStorage.getItem(SKIP) === '1';
    }
    catch {
        return false;
    }
}
export function remember() { document.cookie = `${PASS}=1; path=/; max-age=${GATE_DAYS * 86400}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`; }
export function skipNow() { try {
    sessionStorage.setItem(SKIP, '1');
}
catch { /* asked again on the next page */ } }
/** Someone signed in is never asked. Unreachable: nobody is stopped by our own fault. */
export async function known() {
    try {
        const r = await fetch(leadsOptions().endpoint, { credentials: 'same-origin', cache: 'no-store' });
        return !r.ok || (await r.json()).pass === true;
    }
    catch {
        return true;
    }
}
