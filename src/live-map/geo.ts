// Where a visitor is, from the headers Cloudflare adds in front of the server: CF-IPCountry always, and with its free managed
// transform "Add visitor location headers" the region, city and position. The server (Caddy) removes these headers from any
// request that did not come through Cloudflare, so a visitor can never set them. The position is rounded to 0.01 degree
// (about 1 km); no address is kept.
export interface VisitorGeo { country: string | null; region: string | null; city: string | null; lat: number | null; lng: number | null }
const NOWHERE: VisitorGeo = { country: null, region: null, city: null, lat: null, lng: null };

/** A latitude or longitude rounded to 0.01 degree, or null when it is not a plain number inside ±max. */
export function roundGeo(v: unknown, max: number): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*-?\d{1,3}(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) && Math.abs(n) <= max ? Math.round(n * 100) / 100 + 0 : null;
}
/** Cloudflare sends a city as UTF-8 bytes (Montréal) and a server reads header bytes as Latin-1: put the letters back. */
function cityName(raw: string): string | null {
  let s = raw.trim();
  if (/[\u0080-\u00ff]/.test(s) && !/[^\u0000-\u00ff]/.test(s)) {
    try { s = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(s, (ch) => ch.charCodeAt(0))); } catch { /* it was text already */ }
  }
  s = s.normalize('NFC').slice(0, 80).trim();
  return /^[\p{L}][\p{L}\p{M}\p{N} .,'’()/-]*$/u.test(s) ? s : null;
}
type HeaderSource = { get(name: string): string | null } | Record<string, string | string[] | undefined>;
export function geoFromHeaders(headers: HeaderSource): VisitorGeo {
  const get = (n: string): string => {
    const v = typeof (headers as { get?: unknown }).get === 'function' ? (headers as { get(n: string): string | null }).get(n) : (headers as Record<string, string | string[] | undefined>)[n];
    return (Array.isArray(v) ? v[0] : v) ?? '';
  };
  const c = get('cf-ipcountry').trim().toUpperCase();
  // XX is unknown and T1 is Tor: no place
  if (!/^[A-Z]{2}$/.test(c) || c === 'XX') return { ...NOWHERE };
  const region = get('cf-region-code').trim().toUpperCase();
  const lat = roundGeo(get('cf-iplatitude'), 90), lng = roundGeo(get('cf-iplongitude'), 180);
  // both or neither; 0,0 is Cloudflare's "do not know", not a visitor in the Gulf of Guinea
  const placed = lat !== null && lng !== null && !(lat === 0 && lng === 0);
  return { country: c, region: /^[A-Z0-9]{1,3}$/.test(region) ? region : null, city: cityName(get('cf-ipcity')), lat: placed ? lat : null, lng: placed ? lng : null };
}
