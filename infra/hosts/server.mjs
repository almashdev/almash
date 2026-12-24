// almash-hosts (REQ-115): says which business a host name belongs to, for Caddy (infra/caddy/Caddyfile). No dependencies, no state on disk.
//
//   GET /ask?domain=<host>   Caddy's on-demand TLS question: 200 when exactly one business claims the host, else 403 (or 503: not known now)
//   GET /route               Caddy's forward_auth with the host in X-Almash-Host: 200 and X-Almash-Slug, else 404 or 503
//   GET /healthz
//
// Every business answers http://<slug>-web:3000/internal/tls-allowed?domain=<host>: 200 with the body "ok" when the host is its own and
// may be served. A host under a business's own domain (businesses.conf) is asked of that business alone, so no other can claim it.
// A business that is down says nothing about a host: it never blocks the others, and keeps the hosts it had for STALE_MS.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const HOST_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const YES_MS = 60_000, NO_MS = 20_000, STALE_MS = 600_000, MAX_CACHE = 5_000, MAX_OPEN = 60;

/** The businesses with their domains: the lines of businesses.conf of kind biz, and every domain on the server. */
export function readRegistry(text) {
  const rows = text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).map((l) => l.trim().split(/\s+/));
  return { brands: rows.filter((r) => r[6] === 'biz').map((r) => ({ slug: r[0], domain: r[7] })), domains: [...new Set(rows.map((r) => r[7]).filter(Boolean))] };
}

/** ask(slug, host) -> true, false, or null when the business did not answer. */
export const askBrand = (timeoutMs = 2_500) => async (slug, host) => {
  try {
    const r = await fetch(`http://${slug}-web:3000/internal/tls-allowed?domain=${encodeURIComponent(host)}`, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    const body = (await r.text()).slice(0, 10).trim();
    if (r.status >= 500) return null;
    return r.status === 200 && body === 'ok';
  } catch { return null; }
};

/** resolve(host) -> { slug } | { slug: null, why: 'unknown' | 'conflict' | 'unsure' | 'busy' }. */
export function createResolver({ registry, ask, log = () => {}, now = Date.now }) {
  const cache = new Map(), open = new Map();
  const keep = (host, v) => { cache.delete(host); cache.set(host, v); if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value); return v; };
  async function look(host) {
    const { brands, domains } = registry(), was = cache.get(host);
    const zone = domains.find((d) => host === d || host.endsWith(`.${d}`));
    const answers = await Promise.all(brands.filter((b) => !zone || b.domain === zone).map(async (b) => {
      const a = await ask(b.slug, host);
      return { slug: b.slug, a: a ?? (was?.slug === b.slug && now() - was.at < STALE_MS ? 'stale' : null) };
    }));
    const yes = answers.filter((x) => x.a);
    // who had it keeps it: a second claim never knocks out a site that works
    const had = was?.slug && yes.find((x) => x.slug === was.slug);
    if (yes.length > 1) {
      log({ level: 'error', event: 'host_conflict', host, claimed_by: yes.map((x) => x.slug), kept_for: had?.slug });
      if (!had) return keep(host, { slug: null, why: 'conflict', at: now(), until: now() + NO_MS });
    }
    // `at` is the last time the business itself said yes: a stale answer does not extend itself
    const one = had ?? yes[0];
    if (one) return keep(host, { slug: one.slug, at: one.a === true ? now() : was.at, until: now() + (one.a === true ? YES_MS : 5_000) });
    // nobody said yes and somebody did not answer: not a no. Not kept, so it is right again as soon as the business is.
    if (answers.some((x) => x.a === null)) return { slug: null, why: 'unsure' };
    return keep(host, { slug: null, why: 'unknown', at: now(), until: now() + NO_MS });
  }
  return async function resolve(raw) {
    const host = String(raw ?? '').toLowerCase().replace(/\.$/, '');
    if (!HOST_RE.test(host)) return { slug: null, why: 'unknown' };
    const hit = cache.get(host);
    if (hit && hit.until > now()) return hit;
    const running = open.get(host);
    if (running) return running;
    if (open.size >= MAX_OPEN) return hit?.slug && now() - hit.at < STALE_MS ? hit : { slug: null, why: 'busy' };
    const p = look(host).finally(() => open.delete(host));
    open.set(host, p);
    return p;
  };
}

export const createApp = (resolve) => createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://hosts');
  const send = (status, text, headers = {}) => { res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers }); res.end(text); };
  try {
    if (url.pathname === '/healthz') return send(200, 'ok');
    const ask = url.pathname === '/ask';
    if (!ask && url.pathname !== '/route') return send(404, 'no');
    const r = await resolve(ask ? url.searchParams.get('domain') : req.headers['x-almash-host']);
    if (r.slug) return send(200, 'ok', { 'x-almash-slug': r.slug });
    if (r.why === 'unsure' || r.why === 'busy') return send(503, 'This site is not answering right now. Try again in a minute.', { 'retry-after': '30' });
    return send(ask ? 403 : 404, 'There is no site at this address.');
  } catch { return send(503, 'This site is not answering right now. Try again in a minute.'); }
});

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.env.REGISTRY ?? '/almash/businesses.conf';
  readRegistry(readFileSync(file, 'utf8'));
  const app = createApp(createResolver({ registry: () => readRegistry(readFileSync(file, 'utf8')), ask: askBrand(), log: (l) => console.log(JSON.stringify(l)) }));
  app.listen(Number(process.env.PORT ?? 3000));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { app.close(() => process.exit(0)); app.closeIdleConnections(); });
}
