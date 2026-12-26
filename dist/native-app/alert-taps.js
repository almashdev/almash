/** The page of an alert: a path of the site, or null. */
export function alertPath(data) {
    const u = data?.url;
    return typeof u === 'string' && u.length <= 500 && /^\/(?![\/\\])/.test(u) ? u : null;
}
const pathOf = (r) => 
// an iPhone keeps what the site sent beside the alert's own words, and shows it here or there by how the alert was sent
alertPath(r.notification.request.content.data) ?? alertPath(r.notification.request.trigger?.payload);
/** Two reports of the same page this close together are one tap. */
export const SAME_TAP_MS = 3_000;
/** Call it once the app can open a page. The tap that started the app is followed first. Returns the function that stops it. */
export function watchAlertTaps(n, f, open, now = Date.now) {
    let last = '', at = -Infinity, on = true;
    const go = (path) => {
        if (!path || !on || (path === last && now() - at < SAME_TAP_MS))
            return;
        last = path;
        at = now();
        open(path);
    };
    const stops = [];
    if (n) {
        try {
            const r = n.getLastNotificationResponse();
            if (r) {
                n.clearLastNotificationResponse();
                go(pathOf(r));
            }
            const s = n.addNotificationResponseReceivedListener((x) => { try {
                n.clearLastNotificationResponse();
            }
            catch { /* nothing kept */ } go(pathOf(x)); });
            stops.push(() => s.remove());
        }
        catch { /* a phone without alerts */ }
    }
    if (f) {
        try {
            f.initial().then((m) => go(alertPath(m?.data)), () => undefined);
            stops.push(f.opened((m) => go(alertPath(m.data))));
        }
        catch { /* a build without the Firebase files */ }
    }
    return () => { on = false; stops.forEach((s) => s()); };
}
