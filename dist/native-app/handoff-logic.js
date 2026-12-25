// A hand-off through the phone's own browser (an outside sign-in or consent screen): pure helpers, so they run under node
// --test. The native part is rn/handoff.ts. What the server asked the app to keep stays in the Keychain or Keystore, never
// in a URL; a universal link brings back the code and the state, and the app then sends the finish act.
/** Plain words for each problem. A brand passes its own for any key it wants to word differently. */
export const HANDOFF_PROBLEM = {
    state: 'That connection attempt has expired. Press Connect again.', google: 'The provider did not finish the connection. Press Connect again.',
    setup: 'The connection keys are not on the server yet. Ask the owner, then connect.', mismatch: 'That connection was not started on this phone. Press Connect again.',
    none: 'Start the connection on this phone first.'
};
/** What came back in the callback link, or null when the link is something else. `callback` matches the link and captures its query string. */
export function readHandoff(url, callback) {
    if (!url)
        return null;
    const m = callback.exec(url);
    if (!m)
        return null;
    const q = new URLSearchParams(m[1]);
    const code = q.get('code'), state = q.get('state'), problem = q.get('problem');
    if (problem)
        return { problem: Object.hasOwn(HANDOFF_PROBLEM, problem) ? problem : 'state' };
    if (code && state && code.length <= 2000 && /^[\x21-\x7e]+$/.test(code) && /^[A-Za-z0-9_-]{10,64}$/.test(state))
        return { code, state };
    return { problem: 'state' };
}
/** A started hand-off is good for 10 minutes, like the server's flow. */
export const HANDOFF_MS = 10 * 60_000;
export function keptFor(raw, back, now = Date.now()) {
    let k = null;
    try {
        k = raw ? JSON.parse(raw) : null;
    }
    catch {
        k = null;
    }
    if (!k || typeof k.state !== 'string' || typeof k.at !== 'number' || typeof k.path !== 'string' || typeof k.finish !== 'string' || !k.keep || typeof k.keep !== 'object')
        return { ok: false, problem: 'none' };
    if (now - k.at > HANDOFF_MS)
        return { ok: false, problem: 'state' };
    if (k.state !== back.state)
        return { ok: false, problem: 'mismatch' };
    return { ok: true, kept: k };
}
