import { lensChannel } from "../lens/model.js";
import { readCapped } from "../lens/server.js";
import { addressKey } from "../security/rate.js";
import { deviceOf, isBot, pageField } from "../track/shared.js";
import { geoFromHeaders } from "./geo.js";
export const PORTALS = /^\/(?:[a-z]{2}\/)?(admin|staff|account|crew|supplier|sso|sign-in|internal|api|app)(\/|$)/i;
const host = (v) => { try {
    return typeof v === 'string' && v ? new URL(v).hostname.toLowerCase().replace(/^www\./, '') : null;
}
catch {
    return null;
} };
export async function visitSeen(rpc, v, o = {}) {
    try {
        const ua = v.headers.get('user-agent');
        if (v.staff || !v.visitor || isBot(ua, o.allowHeadless))
            return false;
        const path = pageField(v.path);
        if (v.event !== 'end' && (!path?.startsWith('/') || PORTALS.test(path) || o.skip?.test(path)))
            return false;
        const base = { event: v.event, visitor: v.visitor, session: v.session ?? (await addressKey(`${v.visitor}|${ua}`, 'visit', '')), path };
        // a beat may start a new visit (the tab came back after half an hour), so it says where from like a page does
        if (v.event === 'end')
            return await rpc('visit_seen', { p: base });
        const from = host(v.referrer), g = geoFromHeaders(v.headers);
        const source = from && from === o.host?.toLowerCase().replace(/^www\./, '') && !v.utm?.source ? null : lensChannel(from, v.utm).channel;
        return await rpc('visit_seen', { p: { ...base, source, device: deviceOf(ua), country: g.country, region: g.region, city: g.city, lat: g.lat?.toString() ?? null, lng: g.lng?.toString() ?? null } });
    }
    catch {
        return false;
    }
}
/** POST of /api/visit. Always 204: the page never learns what was kept. */
export function createVisitRoute(d) {
    const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    return async (req) => {
        if ((req.headers.get('sec-fetch-site') ?? '').toLowerCase() === 'cross-site')
            return new Response(null, { status: 403 });
        const text = await readCapped(req, 4096);
        let b;
        try {
            b = text ? JSON.parse(text) : null;
        }
        catch {
            b = null;
        }
        if (!b || typeof b !== 'object' || !['page', 'beat', 'end'].includes(b.e))
            return none();
        const s = (k) => (typeof b[k] === 'string' ? b[k].slice(0, 120) : undefined);
        await visitSeen(d.rpc, { headers: req.headers, event: b.e, path: b.p, session: /^[A-Za-z0-9_-]{8,64}$/.test(s('s') ?? '') ? s('s') : null, visitor: await d.visitor(req), referrer: b.r,
            utm: { ...(s('us') ? { source: s('us') } : {}), ...(s('um') ? { medium: s('um') } : {}) }, staff: (await d.staff?.(req)) ?? false }, { host: new URL(req.url).hostname, ...d });
        return none();
    };
}
