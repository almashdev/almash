import { createHash } from 'node:crypto';

// The server's half: the device makes one key per file (and per save) and sends it with every try, so a retry after a lost
// answer gets the first answer back and nothing is stored twice. Rows: sql/uploads.sql.tmpl.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The request's key, or null (a plain form, an old app): then nothing is remembered and it works as before. */
export function uploadKey(from: Headers | string | null | undefined): string | null {
  const v = typeof from === 'string' ? from : from?.get('idempotency-key');
  return v && UUID.test(v) ? v : null;
}

/** Where the file goes: the same key always gives the same place, so a second store writes over the first and never beside it. */
export function uploadObjectKey(prefix: string, owner: string, key: string | null, ext: string): string {
  if (!/^[a-z0-9][a-z0-9/_-]*$/i.test(prefix) || !/^[a-z0-9]{2,5}$/.test(ext)) throw new Error('uploads: bad object key');
  const id = createHash('sha256').update(`${owner}\n${key ?? globalThis.crypto.randomUUID()}`).digest('hex').slice(0, 40);
  return `${prefix.replace(/\/+$/, '')}/${id}.${ext}`;
}

export type Rpc = <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
export type Stored<T> = { ok: true; answer: T; again: boolean } | { ok: false; busy: true };

/**
 * Runs `store` once for a key. Again with the same key: the first answer. While the first try is still at work: busy (answer
 * 503, the device tries again). `store` throwing lets the key go, so the next try starts clean. `owner` is the signed-in
 * account's id from the session, never from the request; `place` names the route ("checkin-photo").
 */
export async function storeOnce<T extends Record<string, unknown>>(rpc: Rpc, o: { owner: string; place: string; key: string | null }, store: () => Promise<T>): Promise<Stored<T>> {
  if (!o.key) return { ok: true, answer: await store(), again: false };
  const who = { p_owner: o.owner, p_place: o.place, p_key: o.key };
  const c = await rpc<{ state: 'new' | 'busy' | 'done'; try?: number; answer?: T }>('upload_claim', who);
  if (c.state === 'done') return { ok: true, answer: c.answer as T, again: true };
  if (c.state === 'busy') return { ok: false, busy: true };
  let answer: T;
  try { answer = await store(); } catch (e) {
    await rpc('upload_release', { ...who, p_try: c.try }).catch(() => undefined);
    throw e;
  }
  // the first answer kept wins, should two tries ever overlap
  const kept = await rpc<T>('upload_done', { ...who, p_answer: answer });
  return { ok: true, answer: kept, again: false };
}
