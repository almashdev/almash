// One typed API client for every brand app (build once). Pure TypeScript, no React Native import.
// Server contract: each site's /api/m/v1 (answers { ok: true, data } or { ok: false, error, code }).

import { askedFirst } from './row-first.ts';

export type ApiCode = 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline';
/** `doc` is an optional view document the server sends with an error (a 404 page): the screen draws it instead of the plain error. */
export type ApiError = { ok: false; error: string; code: ApiCode; doc?: unknown };
/** `savedAt`: the site was not reached and this is the copy kept on the phone at that time (saved.ts). */
export type Answer<T> = { ok: true; data: T; savedAt?: number } | ApiError;
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;

export function query(o: Record<string, string | number | boolean | null | undefined>): string {
  const p = Object.entries(o)
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v === true ? '1' : String(v))}`);
  return p.length ? `?${p.join('&')}` : '';
}
export const seg = (s: string) => encodeURIComponent(s);

/**
 * An address of ours never ends in "/": Next.js answers "/v/" (the home page) with a redirect, and an iPhone follows it without the
 * sign-in, so a signed-in person got the visitor's home page.
 */
export const address = (path: string) => path.replace(/^([^?]*?)\/+(?=\?|$)/, '$1');

/**
 * `buildHeader` is the brand's build header name, for example x-ajar-build. While the site starts again (a new release) the
 * server in front of it answers 502, 503 or 504 with no answer of ours: a read asks once more after `pause`, a write never does.
 */
export function createClient(base: string, build: number, buildHeader: string, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch, pause = 1_500) {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', [buildHeader]: String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      for (let left = method === 'GET' ? 1 : 0; ; left--) {
        const r = await f(`${base}${address(path)}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
        const j = (await r.json().catch(() => null)) as Answer<T> | null;
        if (j && typeof j === 'object' && 'ok' in j) return j.ok && method === 'GET' ? { ...j, data: askedFirst(j.data) } : j;
        if (left < 1 || ![502, 503, 504].includes(r.status)) break;
        await new Promise((ok) => setTimeout(ok, pause));
      }
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  return { get: <T>(path: string) => call<T>('GET', path), post: <T>(path: string, body: unknown = {}) => call<T>('POST', path, body) };
}
