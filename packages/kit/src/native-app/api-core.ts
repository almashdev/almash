// One typed API client for every brand app (build once). Pure TypeScript, no React Native import.
// Server contract: each site's /api/m/v1 (answers { ok: true, data } or { ok: false, error, code }).

export type ApiCode = 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline';
/** `doc` is an optional view document the server sends with an error (a 404 page): the screen draws it instead of the plain error. */
export type ApiError = { ok: false; error: string; code: ApiCode; doc?: unknown };
export type Answer<T> = { ok: true; data: T } | ApiError;
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export function query(o: Record<string, string | number | boolean | null | undefined>): string {
  const p = Object.entries(o)
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v === true ? '1' : String(v))}`);
  return p.length ? `?${p.join('&')}` : '';
}
export const seg = (s: string) => encodeURIComponent(s);

/** `buildHeader` is the brand's build header name, for example x-ajar-build. */
export function createClient(base: string, build: number, buildHeader: string, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch) {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', [buildHeader]: String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  return { get: <T>(path: string) => call<T>('GET', path), post: <T>(path: string, body: unknown = {}) => call<T>('POST', path, body) };
}
