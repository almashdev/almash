export const FLEET_BASE = 'https://carmacars.ca';
const okCar = (c) => {
    const o = c;
    return !!o && typeof o.id === 'string' && typeof o.name === 'string' && typeof o.daily_cad === 'number' && o.daily_cad > 0
        && typeof o.book_url === 'string' && /^https:\/\/[^/]*carmacars\.ca\//.test(o.book_url);
};
/** `ref` is "boook" or "ajar": the API tags each address with it. `fetcher` is injected so tests need no network. */
export async function fetchFleet(ref, opts = {}) {
    const f = opts.fetcher ?? fetch;
    try {
        const r = await f(`${opts.base ?? FLEET_BASE}/api/public/fleet?ref=${ref}`, { next: { revalidate: opts.revalidate ?? 300 } });
        if (!r.ok)
            return [];
        const j = (await r.json());
        return j.v === 1 && Array.isArray(j.cars) ? j.cars.filter(okCar) : [];
    }
    catch {
        return [];
    }
}
/** The one line every place that lists these cars must carry. */
export const FLEET_CREDIT = 'Booked through CarmaCars.ca';
