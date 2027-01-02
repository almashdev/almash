// How long staff pages take to open (REQ-150). One call at the start of the server times every page under /staff and /admin, without a
// change to any page: Node itself says when a request starts (node:diagnostics_channel). Kept are the route's pattern and the milliseconds:
// no person, no record number, no search. README.md beside this file. Server only.
import { subscribe } from 'node:diagnostics_channel';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

export interface PageTime { route: string; ms: number }
export interface WatchPages {
  /** app.page_time_add(p), through the business's own server door */
  save: (rows: PageTime[]) => Promise<unknown>;
  /** the pages to time; /staff and /admin when left out */
  under?: readonly string[];
  /** how often the times are written, ms; each minute when left out */
  every?: number;
  /** the list of routes Next writes at the build; found by itself in the app's folder */
  manifest?: string;
}
type Route = { page: string; regex: string };

/** The pattern of a path, from Next's own list of routes: /staff/leads/[id]. A path that is in no list keeps its first two parts only. */
export function routePattern(routes: readonly Route[] = []): (path: string) => string {
  const known = routes.map((r) => [new RegExp(r.regex), r.page] as const);
  return (path) => {
    const hit = known.find(([re]) => re.test(path));
    if (hit) return hit[1];
    const parts = path.split('/').filter(Boolean);
    return `/${[...parts.slice(0, 2).map((s) => (/^[a-z]+(-[a-z]+)*$/.test(s) ? s : '[id]')), ...(parts.length > 2 ? ['[...]'] : [])].join('/')}`;
  };
}

function readRoutes(file?: string): Route[] {
  try {
    const m = JSON.parse(readFileSync(/* turbopackIgnore: true */ file ?? join(/* turbopackIgnore: true */ process.cwd(), '.next', 'routes-manifest.json'), 'utf8')) as { staticRoutes?: Route[]; dynamicRoutes?: Route[] };
    return [...(m.staticRoutes ?? []), ...(m.dynamicRoutes ?? [])];
  } catch { return []; }
}

/** A person opened this page: no form, no file, and not a page the browser fetches ahead of a press. */
function opens(req: IncomingMessage): boolean {
  const h = req.headers;
  return req.method === 'GET' && !h['next-router-prefetch'] && !h['next-router-segment-prefetch'] && !/prefetch/i.test(`${h.purpose ?? ''} ${h['sec-purpose'] ?? ''}`);
}
// somebody who left before the page was there counts once they had waited this long: the worst pages would be missing otherwise
const LEFT_AFTER = 4000;

/** Starts once for the process; a second call does nothing. Times are written each minute and lost when the server stops or the write
 *  fails: they are a measure, never a reason for a page to fail. */
export function watchPages({ save, under = ['/staff', '/admin'], every = 60_000, manifest }: WatchPages): void {
  const g = globalThis as { __almashPageTime?: boolean };
  if (g.__almashPageTime) return;
  g.__almashPageTime = true;
  const pattern = routePattern(readRoutes(manifest));
  let rows: PageTime[] = [];
  subscribe('http.server.request.start', (message) => {
    const { request, response } = message as { request: IncomingMessage; response: ServerResponse };
    const path = (request.url ?? '').split(/[?#]/)[0]!;
    if (!under.some((u) => path === u || path.startsWith(`${u}/`)) || !opens(request)) return;
    const t0 = performance.now();
    response.once('close', () => {
      const ms = Math.round(performance.now() - t0);
      const done = response.writableFinished && response.statusCode === 200 && /^text\/(html|x-component)\b/.test(String(response.getHeader('content-type') ?? ''));
      if ((done || (!response.writableFinished && ms >= LEFT_AFTER)) && rows.length < 1000) rows.push({ route: pattern(path), ms });
    });
  });
  setInterval(() => {
    if (!rows.length) return;
    const batch = rows;
    rows = [];
    void (async () => save(batch))().catch((e: unknown) => console.error(`page times not written: ${e instanceof Error ? e.name : 'error'}`));
  }, every).unref();
}
