// What the browser's Airwallex card box needs (airwallex-browser.ts), as one opaque string: the intent, its client secret
// (60 minutes), the currency, how it is captured and whether the card is saved for later charges. Nothing secret to the
// site: Airwallex.js needs exactly this. Pure, shared by the server (airwallex.ts) and the browser.
export const dropInToken = (t) => `awx:${btoa(JSON.stringify({ v: 1, ...t }))}`;
export function readDropInToken(s) {
    if (!s.startsWith('awx:'))
        return null;
    try {
        const t = JSON.parse(atob(s.slice(4)));
        return t.v === 1 && t.intent && t.secret ? t : null;
    }
    catch {
        return null;
    }
}
/** The form opened from this token is over: `seen` is when the page first had the token, on the person's own clock. */
export const dropInLapsed = (t, seen, now) => t.left !== undefined && now - seen >= t.left;
