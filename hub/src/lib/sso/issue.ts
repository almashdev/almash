import type { KeyObject } from 'node:crypto';
import { randomToken } from '../crypto/enc.ts';
import { signEdDSA } from './jws.ts';
import { ACTOR_TTL_S, HUB_ISSUER, SSO_TTL_S, TYP_ACTOR, TYP_CUSTOMER, TYP_SSO, type ActorClaims, type CustomerClaims, type CustomerExchangeClaims, type ExchangeClaims, type SsoClaims } from './claims.ts';

export interface Signer { kid: string; key: KeyObject }

/** The 5-minute SSO assertion for one business (6.4). */
export function issueAssertion(c: ExchangeClaims, signer: Signer, opts: { iss?: string; now?: number } = {}): string {
  const iat = Math.floor((opts.now ?? Date.now()) / 1000);
  const claims: SsoClaims = {
    iss: opts.iss ?? HUB_ISSUER, aud: c.aud, sub: c.sub, sid: c.sid, email: c.email, name: c.name, role: c.role,
    functions: c.functions ?? [], owner: !!c.owner, aal: c.aal, sfa: c.sfa, mv: c.mv, nonce: c.nonce,
    iat, exp: iat + SSO_TTL_S, jti: randomToken(16)
  };
  return signEdDSA({ alg: 'EdDSA', typ: TYP_SSO, kid: signer.kid }, claims, signer.key);
}

/** The 5-minute customer assertion for one brand (0033): the proven address and nothing else. */
export function issueCustomerAssertion(c: CustomerExchangeClaims, signer: Signer, opts: { iss?: string; now?: number } = {}): string {
  const iat = Math.floor((opts.now ?? Date.now()) / 1000);
  const claims: CustomerClaims = { iss: opts.iss ?? HUB_ISSUER, aud: c.aud, sub: c.sub, email: c.email, email_verified: true, nonce: c.nonce, iat, exp: iat + SSO_TTL_S, jti: randomToken(16) };
  return signEdDSA({ alg: 'EdDSA', typ: TYP_CUSTOMER, kid: signer.kid }, claims, signer.key);
}

/** The 60-second actor token sent as x-almash-actor with a page read or an action (7.1). */
export function issueActor(c: { sub: string; sid: string; role: string; aud: string; aal: string }, signer: Signer, opts: { iss?: string; now?: number } = {}): string {
  const iat = Math.floor((opts.now ?? Date.now()) / 1000);
  const claims: ActorClaims = { iss: opts.iss ?? HUB_ISSUER, aud: c.aud, sub: c.sub, sid: c.sid, role: c.role, aal: c.aal, iat, exp: iat + ACTOR_TTL_S, jti: randomToken(12) };
  return signEdDSA({ alg: 'EdDSA', typ: TYP_ACTOR, kid: signer.kid }, claims, signer.key);
}
