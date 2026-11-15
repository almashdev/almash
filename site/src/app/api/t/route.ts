import { cleanBeacon, isBot, MAX_BEACON_BYTES } from '@kit/track/shared.ts';
import { call } from '@/server/db';
import { visitorKey } from '@/server/request';

// The first-party beacon. Always answers 204 so a page never waits on it; bots and oversized or malformed batches are dropped.
export const dynamic = 'force-dynamic';
const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');
  if (isBot(ua)) return done();
  const raw = await req.text();
  if (raw.length > MAX_BEACON_BYTES) return done();
  let body: unknown; try { body = JSON.parse(raw); } catch { return done(); }
  const b = cleanBeacon(body, ua);
  if (!b || !b.events.length) return done();
  const country = req.headers.get('cf-ipcountry');
  await call('track', { sid: b.sid, visitor: await visitorKey(req.headers), device: b.device, ref: b.ref, landing: b.landing, utm: b.utm ?? {},
    country: country && /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null, events: b.events.map((e) => ({ k: e.k, path: e.path, d: e.d ?? {} })) }).catch(() => undefined);
  return done();
}
