// One typed API client for every brand app (build once). Pure TypeScript, no React Native import.
// Server contract: each site's /api/m/v1 (answers { ok: true, data } or { ok: false, error, code }).
export function query(o) {
    const p = Object.entries(o)
        .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v === true ? '1' : String(v))}`);
    return p.length ? `?${p.join('&')}` : '';
}
export const seg = (s) => encodeURIComponent(s);
/** `buildHeader` is the brand's build header name, for example x-ajar-build. */
export function createClient(base, build, buildHeader, getToken, f = fetch) {
    async function call(method, path, body) {
        const token = await getToken();
        const headers = { accept: 'application/json', [buildHeader]: String(build) };
        if (token)
            headers.authorization = `Bearer ${token}`;
        if (body !== undefined)
            headers['content-type'] = 'application/json';
        try {
            const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
            const j = (await r.json().catch(() => null));
            if (j && typeof j === 'object' && 'ok' in j)
                return j;
            return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
        }
        catch {
            return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
        }
    }
    return { get: (path) => call('GET', path), post: (path, body = {}) => call('POST', path, body) };
}
