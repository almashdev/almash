// IndexNow: tell search engines which addresses changed (Bing, Yandex, Seznam and the others that share the protocol).
// The key is public by design: the site serves it at /indexnow.txt so the engines can check it belongs to this site.
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const validIndexNowKey = (k: unknown): k is string => typeof k === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(k);

export function indexNowBody(origin: string, key: string, paths: readonly string[]) {
  const base = origin.replace(/\/$/, '');
  return { host: new URL(base).host, key, keyLocation: `${base}/indexnow.txt`, urlList: paths.filter((p) => p.startsWith('/')).slice(0, 10_000).map((p) => base + p) };
}
/** 200 and 202 are accepted. Anything else throws with its status, so the caller keeps the paths for the next run. */
export async function indexNowSubmit(origin: string, key: string, paths: readonly string[], f: typeof fetch = fetch): Promise<void> {
  const r = await f(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(indexNowBody(origin, key, paths)), signal: AbortSignal.timeout(10_000) });
  if (r.status !== 200 && r.status !== 202) throw new Error(`IndexNow answered ${r.status}`);
}
