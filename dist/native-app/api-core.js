// One typed API client for every brand app (build once). Pure TypeScript, no React Native import.
// Server contract: each site's /api/m/v1 (answers { ok: true, data } or { ok: false, error, code }).
import { askedFirst } from "./row-first.js";
export function query(o) {
    const p = Object.entries(o)
        .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v === true ? '1' : String(v))}`);
    return p.length ? `?${p.join('&')}` : '';
}
export const seg = (s) => encodeURIComponent(s);
/**
 * An address of ours never ends in "/": Next.js answers "/v/" (the home page) with a redirect, and an iPhone follows it without the
 * sign-in, so a signed-in person got the visitor's home page.
 */
export const address = (path) => path.replace(/^([^?]*?)\/+(?=\?|$)/, '$1');
/**
 * `buildHeader` is the brand's build header name, for example x-ajar-build. While the site starts again (a new release) the
 * server in front of it answers 502, 503 or 504 with no answer of ours: a read asks once more after `pause`, a write never does.
 */
export function createClient(base, build, buildHeader, getToken, f = fetch, pause = 1_500) {
    async function call(method, path, body) {
        const token = await getToken();
        const headers = { accept: 'application/json', [buildHeader]: String(build) };
        if (token)
            headers.authorization = `Bearer ${token}`;
        if (body !== undefined)
            headers['content-type'] = 'application/json';
        try {
            for (let left = method === 'GET' ? 1 : 0;; left--) {
                const r = await f(`${base}${address(path)}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
                const j = (await r.json().catch(() => null));
                if (j && typeof j === 'object' && 'ok' in j)
                    return j.ok && method === 'GET' ? { ...j, data: askedFirst(j.data) } : j;
                if (left < 1 || ![502, 503, 504].includes(r.status))
                    break;
                await new Promise((ok) => setTimeout(ok, pause));
            }
            return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
        }
        catch {
            return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
        }
    }
    return { get: (path) => call('GET', path), post: (path, body = {}) => call('POST', path, body) };
}
