// REQ-104 (CarmaCars REQ-1193): the CarmaCars fleet as Boook and Ajar show it. Reads carmacars.ca/api/public/fleet and keeps
// only well-formed cars; a failed read gives an empty list, never an error page. No React here (Node tests import this).
export interface FleetCar {
  id: string; name: string; make: string; model: string; year: number | null; class: string; seats: number | null; transmission: string | null;
  fuel: string; area: string | null; daily_cad: number; weekly_cad: number | null; monthly_cad: number | null; km_per_day: number;
  photo: string | null; photo_alt: string | null; url: string; book_url: string;
}
export const FLEET_BASE = 'https://carmacars.ca';
const okCar = (c: unknown): c is FleetCar => {
  const o = c as Partial<FleetCar> | null;
  return !!o && typeof o.id === 'string' && typeof o.name === 'string' && typeof o.daily_cad === 'number' && o.daily_cad > 0
    && typeof o.book_url === 'string' && /^https:\/\/[^/]*carmacars\.ca\//.test(o.book_url);
};
/** `ref` is "boook" or "ajar": the API tags each address with it. `fetcher` is injected so tests need no network. */
export async function fetchFleet(ref: 'boook' | 'ajar', opts: { base?: string; fetcher?: typeof fetch; revalidate?: number } = {}): Promise<FleetCar[]> {
  const f = opts.fetcher ?? fetch;
  try {
    const r = await f(`${opts.base ?? FLEET_BASE}/api/public/fleet?ref=${ref}`, { next: { revalidate: opts.revalidate ?? 300 } } as RequestInit);
    if (!r.ok) return [];
    const j = (await r.json()) as { v?: number; cars?: unknown[] };
    return j.v === 1 && Array.isArray(j.cars) ? j.cars.filter(okCar) : [];
  } catch { return []; }
}
/** The one line every place that lists these cars must carry. */
export const FLEET_CREDIT = 'Booked through CarmaCars.ca';
