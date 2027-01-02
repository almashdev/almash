export const minutes = (n) => (n === 0 ? 'at once' : n === 60 ? 'after an hour' : `after ${n} ${n === 1 ? 'minute' : 'minutes'}`);
/** The one sentence on the card. */
export function reachWords(s) {
    const next = s.after_app === 'email' ? 'an email' : 'WhatsApp, and a text when WhatsApp does not arrive';
    if (!s.is_on)
        return 'Off. Alerts stay in the app and on the website.';
    if (!s.kinds.length)
        return 'On, but no alert is chosen yet, so every alert stays in the app.';
    return `An alert nobody opened in the app is followed by ${next}.`;
}
/** What the form sends to app.reach_set. kind:<code> is '' (stays in the app) or a wait. */
export function reachForm(fd) {
    const kinds = [...fd.entries()].filter(([k, v]) => k.startsWith('kind:') && ['urgent', 'normal', 'slow'].includes(String(v))).map(([k, v]) => ({ code: k.slice(5), wait: String(v) }));
    const out = { is_on: fd.get('is_on') === 'on', kinds };
    for (const k of ['urgent_min', 'normal_min', 'slow_min', 'per_day']) {
        const v = String(fd.get(k) ?? '');
        if (/^\d{1,3}$/.test(v))
            out[k] = Number(v);
    }
    return out;
}
