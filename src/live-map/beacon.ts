import { lensChannel } from '../lens/model.ts';
import { readCapped } from '../lens/server.ts';
import { addressKey } from '../security/rate.ts';
import { deviceOf, isBot, pageField } from '../track/shared.ts';
import { geoFromHeaders } from './geo.ts';
import type { LiveMapRpc } from './server.ts';

// A visitor's sign of life for the Live map (app.visit_seen). A brand whose beacon already runs calls visitSeen from it with what
// it knows; one without a beacon uses createVisitRoute at /api/visit and startVisits (visits.ts) in its public layout. Bots,
// staff and private portals are left out; the page is stored without its query and with private links masked; the network
// address is only ever a daily hash. It never throws and never slows the visitor: a map is not worth a failed page.
export type VisitEvent = 'page' | 'beat' | 'end';
export interface Visit {
  headers: Headers;
  event: VisitEvent;
  path: unknown;
  /** the brand's daily anonymous visitor key, made on the server */
  visitor: string | null;
  /** the beacon's own session id; without one a browser is one visit */
  session?: string | null;
  referrer?: unknown;
  utm?: { source?: string; medium?: string };
  /** a signed-in member of staff is not a visitor */
  staff?: boolean;
}
export interface VisitOptions { /** the brand's private first segments, for instance /^\/(admin|staff|account|sso)(\/|$)/ */ skip?: RegExp; /** the site's own host: a visit from it has no new source */ host?: string; allowHeadless?: boolean }
export const PORTALS = /^\/(?:[a-z]{2}\/)?(admin|staff|account|crew|supplier|sso|sign-in|internal|api|app)(\/|$)/i;

const host = (v: unknown): string | null => { try { return typeof v === 'string' && v ? new URL(v).hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; } };
export async function visitSeen(rpc: LiveMapRpc, v: Visit, o: VisitOptions = {}): Promise<boolean> {
  try {
    const ua = v.headers.get('user-agent');
    if (v.staff || !v.visitor || isBot(ua, o.allowHeadless)) return false;
    const path = pageField(v.path);
    if (v.event !== 'end' && (!path?.startsWith('/') || PORTALS.test(path) || o.skip?.test(path))) return false;
    const base = { event: v.event, visitor: v.visitor, session: v.session ?? (await addressKey(`${v.visitor}|${ua}`, 'visit', ''))!, path };
    // a beat may start a new visit (the tab came back after half an hour), so it says where from like a page does
    if (v.event === 'end') return await rpc<boolean>('visit_seen', { p: base });
    const from = host(v.referrer), g = geoFromHeaders(v.headers);
    const source = from && from === o.host?.toLowerCase().replace(/^www\./, '') && !v.utm?.source ? null : lensChannel(from, v.utm).channel;
    return await rpc<boolean>('visit_seen', { p: { ...base, source, device: deviceOf(ua), country: g.country, region: g.region, city: g.city, lat: g.lat?.toString() ?? null, lng: g.lng?.toString() ?? null } });
  } catch { return false; }
}

export interface VisitRouteDeps extends VisitOptions {
  rpc: LiveMapRpc;
  /** the daily anonymous visitor key, from the address the server trusts (security/rate.ts addressKey) */
  visitor: (req: Request) => Promise<string | null>;
  staff?: (req: Request) => boolean | Promise<boolean>;
}
/** POST of /api/visit. Always 204: the page never learns what was kept. */
export function createVisitRoute(d: VisitRouteDeps): (req: Request) => Promise<Response> {
  const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  return async (req) => {
    if ((req.headers.get('sec-fetch-site') ?? '').toLowerCase() === 'cross-site') return new Response(null, { status: 403 });
    const text = await readCapped(req, 4096);
    let b: Record<string, unknown> | null;
    try { b = text ? (JSON.parse(text) as Record<string, unknown> | null) : null; } catch { b = null; }
    if (!b || typeof b !== 'object' || !['page', 'beat', 'end'].includes(b.e as string)) return none();
    const s = (k: string) => (typeof b![k] === 'string' ? (b![k] as string).slice(0, 120) : undefined);
    await visitSeen(d.rpc, { headers: req.headers, event: b.e as VisitEvent, path: b.p, session: /^[A-Za-z0-9_-]{8,64}$/.test(s('s') ?? '') ? s('s')! : null, visitor: await d.visitor(req), referrer: b.r,
      utm: { ...(s('us') ? { source: s('us')! } : {}), ...(s('um') ? { medium: s('um')! } : {}) }, staff: (await d.staff?.(req)) ?? false }, { host: new URL(req.url).hostname, ...d });
    return none();
  };
}
