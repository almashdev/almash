import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { generateEd25519, signJws, type Jwk } from './jwt.ts';
import { SSO_TYP, DEFAULT_ISSUER } from './verify.ts';
import { CUSTOMER_TYP } from '../customer-login/verify.ts';
import { ACTOR_TYP } from '../internal/actor.ts';

// A fake hub for tests and end-to-end runs (spec 8.1 step 8). Load it only by dynamic import() from a test, never from
// a production path. It issues real Ed25519-signed assertions and actor tokens, publishes /.well-known/jwks.json, and
// answers the sign-in redirect, the code exchange and the 5-minute check.

export interface FakeStaff { id: string; email: string; name: string; role: string; functions?: string[]; owner?: boolean; aal?: 'aal1' | 'aal2' }

export interface FakeCustomer { id: string; email: string }

export class FakeHub {
  readonly kid: string;
  private priv: CryptoKey;
  readonly publicJwk: Jwk;
  readonly issuer: string;
  private constructor(priv: CryptoKey, publicJwk: Jwk, issuer: string) { this.priv = priv; this.publicJwk = publicJwk; this.issuer = issuer; this.kid = publicJwk.kid!; }
  static async create(kid = 'hub-test-1', issuer = DEFAULT_ISSUER) {
    const k = await generateEd25519(kid);
    return new FakeHub(k.privateKey, k.publicJwk, issuer);
  }
  get jwks() { return { keys: [this.publicJwk] }; }

  /** An assertion for one business sign-in. Overrides let a test forge bad ones (wrong aud, old iat, no second factor). */
  async assertion(o: { aud: string; nonce: string; staff: FakeStaff; now?: number; overrides?: Record<string, unknown>; header?: Record<string, unknown> }): Promise<string> {
    const iat = Math.floor((o.now ?? Date.now()) / 1000);
    const payload = {
      iss: this.issuer, aud: o.aud, sub: o.staff.id, sid: crypto.randomUUID(), email: o.staff.email, name: o.staff.name, role: o.staff.role,
      functions: o.staff.functions ?? [], owner: o.staff.owner ?? false, aal: o.staff.aal ?? 'aal2', sfa: iat - 30, mv: 1, nonce: o.nonce,
      iat, exp: iat + 300, jti: crypto.randomUUID().replace(/-/g, '').slice(0, 22), ...o.overrides
    };
    return signJws({ alg: 'EdDSA', typ: SSO_TYP, kid: this.kid, ...o.header }, payload, this.priv);
  }
  /** A customer's assertion for one brand (@almash/kit/customer-login). */
  async customerAssertion(o: { aud: string; nonce: string; customer: FakeCustomer; now?: number; overrides?: Record<string, unknown>; header?: Record<string, unknown> }): Promise<string> {
    const iat = Math.floor((o.now ?? Date.now()) / 1000);
    return signJws({ alg: 'EdDSA', typ: CUSTOMER_TYP, kid: this.kid, ...o.header }, { iss: this.issuer, aud: o.aud, sub: o.customer.id, email: o.customer.email, email_verified: true,
      nonce: o.nonce, iat, exp: iat + 300, jti: crypto.randomUUID().replace(/-/g, '').slice(0, 22), ...o.overrides }, this.priv);
  }
  /** A 60 second actor token (header x-almash-actor). */
  async actor(o: { aud: string; staffId: string; role: string; sid?: string; now?: number }): Promise<string> {
    const iat = Math.floor((o.now ?? Date.now()) / 1000);
    return signJws({ alg: 'EdDSA', typ: ACTOR_TYP, kid: this.kid }, { iss: this.issuer, aud: o.aud, sub: o.staffId, role: o.role, sid: o.sid ?? crypto.randomUUID(), iat, exp: iat + 60 }, this.priv);
  }

  /** A real HTTP server (a `fresh=1` authorize is a step-up): GET /.well-known/jwks.json, GET /sso/authorize (redirects back with a code), POST
   *  /internal/v1/sso/exchange, POST /internal/v1/sso/check. One staff member signs in, whoever asks. With `customer` and
   *  `customerRedirects` also GET /id/authorize and POST /internal/v1/customer/exchange (PKCE checked, answer in the hub's
   *  { data } envelope); `customerRefusal` sends every customer back with that error. */
  async listen(o: { staff: FakeStaff; customer?: FakeCustomer; customerRedirects?: Record<string, string>; customerRefusal?: 'switched_off' | 'cancelled'; redirects: Record<string, string>; port?: number; reuseSecondFactor?: boolean }): Promise<{ url: string; close(): Promise<void>; revoke(sid: string): void }> {
    const codes = new Map<string, { slug: string; nonce: string; fresh: boolean }>();
    const customerCodes = new Map<string, { slug: string; nonce: string; challenge: string | null }>();
    const revoked = new Set<string>();
    const sids = new Map<string, string>();
    const server: Server = createServer(async (req, res) => {
      const u = new URL(req.url ?? '/', 'http://hub.test');
      const send = (status: number, body: unknown, headers: Record<string, string> = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
      if (u.pathname === '/.well-known/jwks.json') return send(200, this.jwks);
      if (u.pathname === '/sso/authorize') {
        const slug = u.searchParams.get('biz') ?? '', state = u.searchParams.get('state') ?? '', nonce = u.searchParams.get('nonce') ?? '';
        const target = o.redirects[slug];
        if (!target) return send(403, { error: 'no access' });
        const code = crypto.randomUUID().replace(/-/g, '') + 'ab';
        codes.set(code, { slug, nonce, fresh: u.searchParams.get('fresh') === '1' });
        res.writeHead(302, { location: `${target}?code=${code}&state=${encodeURIComponent(state)}` }); return res.end();
      }
      if (u.pathname === '/internal/v1/sso/exchange' && req.method === 'POST') {
        let raw = ''; for await (const c of req) raw += c;
        const code = (JSON.parse(raw || '{}') as { code?: string }).code ?? '';
        const c = codes.get(code); codes.delete(code);   // single use
        if (!c) return send(400, { error: { code: 'bad_code', message: 'The code is not valid.' } });
        // a step-up asks for the second factor again (sfa is now); `reuseSecondFactor` simulates a hub that reuses its warm session
        const now = Date.now();
        const a = await this.assertion({ aud: c.slug, nonce: c.nonce, staff: o.staff, now, ...(c.fresh ? { overrides: { sfa: Math.floor(now / 1000) - (o.reuseSecondFactor ? 3600 : 0) } } : {}) });
        sids.set(JSON.parse(Buffer.from(a.split('.')[1]!, 'base64url').toString()).sid, c.slug);
        return send(200, { assertion: a, data: { assertion: a } });   // the hub's own shape: lib/internal/envelope.ts
      }
      if (u.pathname === '/internal/v1/sso/check' && req.method === 'POST') {
        let raw = ''; for await (const c of req) raw += c;
        const { sid } = JSON.parse(raw || '{}') as { sid?: string };
        const active = !!sid && !revoked.has(sid);
        const data = { active, role: o.staff.role, functions: o.staff.functions ?? [], mv: 1, sfa: Math.floor(Date.now() / 1000) };
        return send(200, { ...data, data });
      }
      if (u.pathname === '/id/authorize') {
        const slug = u.searchParams.get('biz') ?? '', back = o.customerRedirects?.[slug];
        if (!back) return send(400, { error: 'unknown brand' });
        const code = crypto.randomUUID().replace(/-/g, '') + 'customer-xy';
        customerCodes.set(code, { slug, nonce: u.searchParams.get('nonce') ?? '', challenge: u.searchParams.get('app') === '1' ? u.searchParams.get('code_challenge') : null });
        res.writeHead(303, { location: `${back}?${new URLSearchParams({ ...(o.customerRefusal ? { error: o.customerRefusal } : { code }), state: u.searchParams.get('state') ?? '' })}` }); return res.end();
      }
      if (u.pathname === '/internal/v1/customer/exchange' && req.method === 'POST') {
        let raw = ''; for await (const c of req) raw += c;
        const { code, verifier } = JSON.parse(raw || '{}') as { code?: string; verifier?: string };
        const c = customerCodes.get(code ?? ''); customerCodes.delete(code ?? '');   // single use
        const challenge = verifier === undefined ? null : createHash('sha256').update(verifier).digest('base64url');
        if (!c || !o.customer || c.challenge !== challenge) return send(403, { error: { code: 'invalid_code', message: 'The code is not valid, was used, or has expired.' } });
        return send(200, { data: { assertion: await this.customerAssertion({ aud: c.slug, nonce: c.nonce, customer: o.customer }) }, next_cursor: null, as_of: new Date().toISOString() });
      }
      send(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    await new Promise<void>((r) => server.listen(o.port ?? 0, '127.0.0.1', () => r()));
    const port = (server.address() as AddressInfo).port;
    return { url: `http://127.0.0.1:${port}`, revoke: (sid) => revoked.add(sid), close: () => new Promise<void>((r) => server.close(() => r())) };
  }
}
