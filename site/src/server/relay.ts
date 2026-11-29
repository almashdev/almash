import 'server-only';
import { call } from './db';

// The old relay's CORS allow-list: each active brand's own site, plus the origins in the relay_origins setting. The old
// site allowed any *.vercel.app origin; that is gone.
let seen = { at: 0, origins: new Set<string>() };
export async function allowedOrigin(origin: string | null): Promise<string | null> {
  if (!origin) return null;
  if (Date.now() - seen.at > 60_000) {
    try {
      const list = await call<string[]>('relay_origins');
      seen = { at: Date.now(), origins: new Set(list.flatMap((u) => { try { const x = new URL(u); return [x.origin, x.origin.replace('://', '://www.')]; } catch { return []; } })) };
    } catch { seen = { ...seen, at: Date.now() }; }
  }
  return seen.origins.has(origin) ? origin : null;
}
export const cors = (origin: string | null): Record<string, string> => (origin ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {});
/** The brand a relay call is for, from the old payload's `source` or `brand` (old names mapped to today's ids). */
export function relayBrand(v: unknown): string {
  const s = typeof v === 'string' ? v.toLowerCase().trim() : '';
  const map: Record<string, string> = { almashauto: 'almash-auto', buybackprogram: 'buyback', ejar: 'ajar' };
  return /^[a-z][a-z0-9-]{1,39}$/.test(map[s] ?? s) ? (map[s] ?? s) : 'almash';
}
