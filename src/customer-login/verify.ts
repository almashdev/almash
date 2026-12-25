import { openHubToken, str, type HubKeys, type JtiStore, type TokenRefusal } from '../sso/verify.ts';

// The hub's proof that a customer owns an email address (REQ-114). The same signature, issuer, audience, time and nonce
// checks as a staff assertion, with a type of its own: a staff token is refused here and this one is refused there.
export const CUSTOMER_TYP = 'almash-customer+jwt';

/** `sub` is the person's Almash login. A closed and reopened login has a new one, so link accounts by `email`. */
export interface CustomerClaims { sub: string; email: string; aud: string; nonce: string; iat: number; exp: number; jti: string }
export type CustomerVerified = { ok: true; claims: CustomerClaims } | { ok: false; reason: TokenRefusal | 'replayed' };

export async function verifyCustomerAssertion(token: string, o: { slug: string; nonce: string; jti: JtiStore; keys: HubKeys; issuer?: string; now?: number }): Promise<CustomerVerified> {
  const t = await openHubToken(token, CUSTOMER_TYP, o);
  if (!t.ok) return t;
  const { sub, email, email_verified, jti, aud, nonce, iat, exp } = t.c;
  if (!str(sub) || !str(jti) || !str(email) || !/^[^@\s]+@[^@\s]+$/.test(email) || email_verified !== true) return { ok: false, reason: 'bad_claims' };
  if (!(await o.jti.remember(jti, new Date((o.now ?? Date.now()) + 10 * 60_000)))) return { ok: false, reason: 'replayed' };
  return { ok: true, claims: { sub, email: email.toLowerCase(), aud, nonce, iat, exp, jti } };
}
