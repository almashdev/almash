import type { KeyObject } from 'node:crypto';
import { decodeJws, publicKeyFromJwk, verifyEdDSA, type Jwk } from './jws.ts';
import { ACTOR_TTL_S, HUB_ISSUER, SKEW_S, SSO_TTL_S, TYP_ACTOR, TYP_SSO, type ActorClaims, type SsoClaims } from './claims.ts';

// verifyAssertion(): what a business app runs on the assertion it got from POST /internal/v1/sso/exchange (6.5).
// Self-contained (node:crypto only) so packages/kit can ship it as @almash/kit/sso unchanged. Every check is required.

export type VerifyFail =
  | 'malformed' | 'bad_alg' | 'bad_typ' | 'unknown_kid' | 'bad_signature' | 'bad_iss' | 'bad_aud'
  | 'expired' | 'too_old' | 'not_yet_valid' | 'bad_nonce' | 'replayed' | 'not_aal2' | 'unknown_role' | 'bad_claims';
export type VerifyResult<T> = { ok: true; claims: T } | { ok: false; reason: VerifyFail };

/**
 * The hub's published keys, cached 10 minutes, refetched once when a token names a kid the cache does not hold.
 * The fetcher is fixed at construction (the internal address from env), never taken from a token.
 */
export class HubKeySet {
  private keys = new Map<string, KeyObject>();
  private at = -Infinity;
  private inflight: Promise<void> | null = null;
  private readonly fetcher: () => Promise<{ keys: Jwk[] }>;
  private readonly ttlMs: number;
  private readonly now: () => number;
  constructor(fetcher: () => Promise<{ keys: Jwk[] }>, ttlMs = 10 * 60_000, now: () => number = Date.now) {
    this.fetcher = fetcher; this.ttlMs = ttlMs; this.now = now;
  }

  private async refresh(): Promise<void> {
    this.inflight ??= (async () => {
      try {
        const set = await this.fetcher();
        const next = new Map<string, KeyObject>();
        for (const j of set?.keys ?? []) {
          if (j.alg !== undefined && j.alg !== 'EdDSA') continue;
          const k = typeof j.kid === 'string' ? publicKeyFromJwk(j) : null;
          if (k && j.kid) next.set(j.kid, k);
        }
        this.keys = next; this.at = this.now();
      } finally { this.inflight = null; }
    })();
    return this.inflight;
  }

  async key(kid: string): Promise<KeyObject | null> {
    if (this.now() - this.at > this.ttlMs) await this.refresh().catch(() => undefined);
    let k = this.keys.get(kid);
    if (!k) { await this.refresh().catch(() => undefined); k = this.keys.get(kid); }
    return k ?? null;
  }
}

/** The key set from env HUB_INTERNAL_URL (http://hub-web:3000 on the server's network), 3-second timeout. */
export function hubKeySetFromEnv(env: Record<string, string | undefined> = process.env): HubKeySet {
  const base = (env.HUB_INTERNAL_URL ?? '').replace(/\/+$/, '');
  if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(base)) throw new Error('HUB_INTERNAL_URL is not set to the hub\'s internal address');
  return new HubKeySet(async () => {
    const r = await fetch(`${base}/.well-known/jwks.json`, { signal: AbortSignal.timeout(3000), redirect: 'error' });
    if (!r.ok) throw new Error(`key set: HTTP ${r.status}`);
    return (await r.json()) as { keys: Jwk[] };
  });
}

const fail = <T>(reason: VerifyFail): VerifyResult<T> => ({ ok: false, reason });
const str = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 512;
const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

async function verifyCommon(token: string, typ: string, keys: HubKeySet) {
  const d = decodeJws(token);
  if (!d) return { err: 'malformed' as const };
  // 1. algorithm and type first: nothing else in the token is looked at before these hold
  if (d.header.alg !== 'EdDSA') return { err: 'bad_alg' as const };
  if (d.header.typ !== typ) return { err: 'bad_typ' as const };
  // 2. a key the hub publishes
  if (!str(d.header.kid)) return { err: 'unknown_kid' as const };
  const key = await keys.key(d.header.kid!);
  if (!key) return { err: 'unknown_kid' as const };
  // 3. signature
  if (!verifyEdDSA(d.input, d.sig, key)) return { err: 'bad_signature' as const };
  return { payload: d.payload };
}

function checkTimes(p: Record<string, unknown>, now: number, ttl: number): VerifyFail | null {
  if (!int(p.iat) || !int(p.exp)) return 'bad_claims';
  const iat = p.iat as number, exp = p.exp as number;
  if (exp - iat > ttl) return 'bad_claims';                    // the hub never issues a longer one
  if (exp + SKEW_S <= now) return 'expired';
  if (iat + ttl + SKEW_S < now) return 'too_old';
  if (iat - SKEW_S > now) return 'not_yet_valid';
  return null;
}

export interface VerifyOptions {
  keys: HubKeySet;
  /** this app's own slug (env ALMASH_BIZ) */
  biz: string;
  /** the nonce in this browser's SSO cookie */
  nonce: string;
  /** the roles this business knows (its own list); an unknown role means no access */
  roles: readonly string[];
  /** records the jti (table app.sso_jti, rows deleted after 10 minutes); false when it was already there */
  markJti: (jti: string, exp: number) => Promise<boolean>;
  issuer?: string;
  /** seconds; defaults to now */
  now?: number;
}

export async function verifyAssertion(token: string, o: VerifyOptions): Promise<VerifyResult<SsoClaims>> {
  const r = await verifyCommon(token, TYP_SSO, o.keys);
  if ('err' in r) return fail(r.err!);
  const p = r.payload;
  const now = o.now ?? Math.floor(Date.now() / 1000);
  // 4. issuer and audience: one slug, never a list
  if (p.iss !== (o.issuer ?? HUB_ISSUER)) return fail('bad_iss');
  if (typeof p.aud !== 'string' || p.aud !== o.biz) return fail('bad_aud');
  // 5. times
  const t = checkTimes(p, now, SSO_TTL_S);
  if (t) return fail(t);
  if (!str(p.sub) || !str(p.sid) || !str(p.jti) || !str(p.role) || !int(p.mv) || !int(p.sfa) || typeof p.owner !== 'boolean'
      || !Array.isArray(p.functions) || !p.functions.every((f) => typeof f === 'string')) return fail('bad_claims');
  // 6. nonce bound to this browser
  if (typeof p.nonce !== 'string' || !o.nonce || p.nonce !== o.nonce) return fail('bad_nonce');
  // 7. single use
  if (!(await o.markJti(p.jti as string, p.exp as number))) return fail('replayed');
  // 8. second factor
  if (p.aal !== 'aal2') return fail('not_aal2');
  // 9. a role this business knows
  if (!o.roles.includes(p.role as string)) return fail('unknown_role');
  return { ok: true, claims: p as unknown as SsoClaims };
}

/** The x-almash-actor token on a signed call from the hub (7.1): EdDSA, 60 seconds, this business only, aal2. */
export async function verifyActor(token: string, o: { keys: HubKeySet; biz: string; issuer?: string; now?: number }): Promise<VerifyResult<ActorClaims>> {
  const r = await verifyCommon(token, TYP_ACTOR, o.keys);
  if ('err' in r) return fail(r.err!);
  const p = r.payload;
  if (p.iss !== (o.issuer ?? HUB_ISSUER)) return fail('bad_iss');
  if (p.aud !== o.biz) return fail('bad_aud');
  const t = checkTimes(p, o.now ?? Math.floor(Date.now() / 1000), ACTOR_TTL_S);
  if (t) return fail(t);
  if (!str(p.sub) || !str(p.sid) || !str(p.role)) return fail('bad_claims');
  if (p.aal !== 'aal2') return fail('not_aal2');
  return { ok: true, claims: p as unknown as ActorClaims };
}
