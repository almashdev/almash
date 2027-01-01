import { openHubToken, str } from "../sso/verify.js";
// The hub's proof that a customer owns an email address (REQ-114). The same signature, issuer, audience, time and nonce
// checks as a staff assertion, with a type of its own: a staff token is refused here and this one is refused there.
export const CUSTOMER_TYP = 'almash-customer+jwt';
export async function verifyCustomerAssertion(token, o) {
    const t = await openHubToken(token, CUSTOMER_TYP, o);
    if (!t.ok)
        return t;
    const { sub, email, email_verified, jti, aud, nonce, iat, exp } = t.c;
    if (!str(sub) || !str(jti) || !str(email) || !/^[^@\s]+@[^@\s]+$/.test(email) || email_verified !== true)
        return { ok: false, reason: 'bad_claims' };
    if (!(await o.jti.remember(jti, new Date((o.now ?? Date.now()) + 10 * 60_000))))
        return { ok: false, reason: 'replayed' };
    return { ok: true, claims: { sub, email: email.toLowerCase(), aud, nonce, iat, exp, jti } };
}
