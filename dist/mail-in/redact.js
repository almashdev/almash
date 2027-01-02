// What is kept of an email never holds a card number, a bank account, a social insurance number or a password (REQ-112).
const luhn = (d) => [...d].reverse().reduce((s, c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); return s + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
// a card number may stand before its date or code: every run of whole groups with 13 to 19 digits is tried
function cards(run) {
    const g = run.split(/([ -]+)/), out = [];
    for (let i = 0; i < g.length; i += 2) {
        let d = '', hit = -1;
        for (let j = i; j < g.length && d.length < 19; j += 2) {
            d += g[j];
            if (d.length > 12 && d.length < 20 && /^[2-6]/.test(d) && luhn(d))
                hit = j;
        }
        if (hit < 0) {
            out.push(g[i], g[i + 1] ?? '');
            continue;
        }
        out.push('[card number removed]', g[hit + 1] ?? '');
        i = hit;
    }
    return out.join('');
}
export const redact = (s) => s
    .replace(/(?<!\d)\d(?:[ -]{0,2}\d){12,}/g, cards)
    .replace(/\b(SIN|social insurance(?: number)?|NAS)\b[^\d\n]{0,20}\d{3}[ -]?\d{3}[ -]?\d{3}\b/gi, '$1 [removed]')
    .replace(/\b(cvv|cvc|password|mot de passe|passcode|account(?: number| no\.?)|transit(?: number)?)\b(\s*(?:is|:|=|#)\s*)[^\s,;]{3,40}/gi, '$1$2[removed]');
/** A person who writes about a code ("my confirmation code is...") is answered: only the code itself and the links go. */
export const withoutCodes = (s) => s.replace(/https?:\/\/[^\s<>"]+/gi, '[removed]').replace(/(\b(?:code|password|pin)\b[^\d\n]{0,20})(?<![-A-Z\d])\d{4,8}\b/gi, '$1[removed]').replace(/^\s*\d{4,8}\s*$/gm, '[removed]');
/** A sign-in code or an account link: from a machine, the words are not kept at all. */
export const isSecret = (subject, text) => /\b(verification|security|sign-?in|log-?in|one-?time|confirmation|2fa|otp)\s+(code|link|password)\b|\byour (?:\w+ )?code (?:is|:)|\breset your password\b|\bcode de (vérification|sécurité)\b/i.test(`${subject}\n${text.slice(0, 2000)}`);
