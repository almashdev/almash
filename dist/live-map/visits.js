'use client';
// The page's side of /api/visit: opened, still open (every 45 seconds while it is on screen), closed. Nothing is stored in the
// browser: the visit's id lives as long as the page's script does. Call it once from the public layout, and again (page) on a
// route change. For a brand that has no beacon of its own.
import { BEAT_MS } from "./config.js";
const id = () => crypto.randomUUID();
let session = null, timer, url = '/api/visit';
function send(e, first = false) {
    const q = first ? new URLSearchParams(location.search) : null;
    const body = JSON.stringify({ e, s: session, p: location.pathname, ...(q ? { r: document.referrer || undefined, us: q.get('utm_source') ?? undefined, um: q.get('utm_medium') ?? undefined } : {}) });
    try {
        if (!navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' })))
            void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => undefined);
    }
    catch { /* a map is not worth an error */ }
}
/** Starts the visit, or tells of a new page in it. */
export function visitPage(to = '/api/visit') {
    if (typeof window === 'undefined')
        return;
    url = to;
    const first = !session;
    session ??= id();
    send('page', first);
    if (!first)
        return;
    timer ??= setInterval(() => { if (document.visibilityState === 'visible')
        send('beat'); }, BEAT_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible')
        send('beat'); });
    // pagehide also fires when the browser keeps the page for the back button: coming back revives the visit
    window.addEventListener('pagehide', () => send('end'));
    window.addEventListener('pageshow', (e) => { if (e.persisted)
        send('page'); });
}
