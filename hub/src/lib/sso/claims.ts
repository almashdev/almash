// The SSO assertion of spec 6.4 and the actor token of 7.1. Shared by the hub (issuing) and business apps (verifying).
export const HUB_ISSUER = 'https://hub.almash.ca';
export const TYP_SSO = 'almash-sso+jwt';
export const TYP_ACTOR = 'almash-actor+jwt';
export const SSO_TTL_S = 300;      // 5 minutes
export const ACTOR_TTL_S = 60;
export const SKEW_S = 30;

export interface SsoClaims {
  iss: string; aud: string; sub: string; sid: string; email: string; name: string;
  role: string; functions: string[]; owner: boolean; aal: 'aal1' | 'aal2'; sfa: number; mv: number;
  nonce: string; iat: number; exp: number; jti: string;
}
export interface ActorClaims { iss: string; aud: string; sub: string; sid: string; role: string; aal: string; iat: number; exp: number; jti: string }

/** The claims the database returns from app.sso_exchange (everything but iss, iat, exp, jti). */
export type ExchangeClaims = Omit<SsoClaims, 'iss' | 'iat' | 'exp' | 'jti'>;
