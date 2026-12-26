export type Reply<T> = ({ ok: true } & T) | { ok: false; message: string };
/** One write of these pages: JSON or a form, and always an answer in plain words. */
export async function post<T = object>(url: string, body: FormData | object): Promise<Reply<T>> {
  try {
    const r = await fetch(url, body instanceof FormData ? { method: 'POST', body } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return ((await r.json().catch(() => null)) as Reply<T> | null) ?? { ok: false, message: 'That did not finish. Try again.' };
  } catch { return { ok: false, message: 'We could not reach the site. Check your connection and try again.' }; }
}
