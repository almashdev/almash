// Verifies a Supabase access token on the server without a round trip to Supabase Auth: the project signs tokens
// with an asymmetric key (ES256, or RS256), whose public half is published at /auth/v1/.well-known/jwks.json. The
// keys are fetched once per Worker isolate and kept for ten minutes; the check is one WebCrypto verify. A token the
// keys cannot check (an older HS256 token, or the key set not reachable) returns null, and the caller asks Supabase
// Auth instead. No imports, so the unit test runs it in Node.
let jwks = null;
const imported = new Map();
const TTL_MS = 10 * 60 * 1000;
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function keys(url, f, now) {
    if (jwks && jwks.url === url && now - jwks.at < TTL_MS)
        return jwks.keys;
    const r = await f(`${url.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`);
    if (!r.ok)
        throw new Error(`jwks ${r.status}`);
    const body = (await r.json());
    jwks = { url, at: now, keys: Array.isArray(body.keys) ? body.keys : [] };
    imported.clear();
    return jwks.keys;
}
function importKey(k) {
    const id = `${k.kid ?? ''}:${k.alg ?? ''}`;
    let p = imported.get(id);
    if (!p) {
        const algo = k.kty === 'EC' ? { name: 'ECDSA', namedCurve: k.crv ?? 'P-256' } : k.kty === 'RSA' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : null;
        const jwk = Object.fromEntries(Object.entries({ kty: k.kty, crv: k.crv, x: k.x, y: k.y, n: k.n, e: k.e }).filter(([, v]) => v !== undefined));
        p = algo ? crypto.subtle.importKey('jwk', jwk, algo, false, ['verify']).catch(() => null) : Promise.resolve(null);
        imported.set(id, p);
    }
    return p;
}
/** The token's claims when its signature, issuer, audience and expiry check out; otherwise null. */
export async function verifyAccessToken(token, supabaseUrl, opts = {}) {
    const parts = token.split('.');
    if (parts.length !== 3)
        return null;
    try {
        const header = JSON.parse(new TextDecoder().decode(b64u(parts[0])));
        if (header.alg !== 'ES256' && header.alg !== 'RS256')
            return null;
        const now = opts.now ?? Date.now();
        const list = await keys(supabaseUrl, opts.fetch ?? fetch, now);
        const jwk = list.find((k) => k.kid === header.kid && (!k.alg || k.alg === header.alg));
        if (!jwk)
            return null;
        const key = await importKey(jwk);
        if (!key)
            return null;
        const algo = header.alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5' };
        const ok = await crypto.subtle.verify(algo, key, b64u(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
        if (!ok)
            return null;
        const c = JSON.parse(new TextDecoder().decode(b64u(parts[1])));
        const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
        if (typeof c.exp !== 'number' || c.exp * 1000 <= now)
            return null;
        if (!aud.includes('authenticated') || c.role !== 'authenticated')
            return null;
        if (typeof c.iss !== 'string' || c.iss !== `${supabaseUrl.replace(/\/$/, '')}/auth/v1`)
            return null;
        if (typeof c.sub !== 'string' || !/^[0-9a-f-]{36}$/i.test(c.sub))
            return null;
        return c;
    }
    catch {
        return null;
    }
}
/** Tests only. */
export function resetJwksCache() { jwks = null; imported.clear(); }
