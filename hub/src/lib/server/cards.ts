import 'server-only';
import { call } from '../db/repo.ts';
import { open } from '../crypto/enc.ts';
import { callBusiness } from './bizclient.ts';
import { env } from './env.ts';
import { cardRows } from './cards-rows.ts';
export { cardRows };

// A business card: a few numbers about one brand, read when the owner opens the Cards page. A business on the hub contract
// answers a signed GET /internal/v1/summary; a brand outside it answers a read-only bearer key (HTTPS only, no redirects,
// 3 seconds, 64 KB at most). Only numbers, short words and yes or no are shown; nothing personal is ever asked for.
export type Card = { ok: true; asOf: string | null; rows: Array<[string, string]> } | { ok: false; message: string };
export interface CardRow { slug: string; name: string; mode: 'contract' | 'bearer'; summary_url: string | null; has_key: boolean; key_set_at: string | null }

export async function fetchCard(row: CardRow): Promise<Card> {
  if (row.mode === 'contract') {
    const r = await callBusiness<Record<string, unknown>>(row.slug, 'GET', '/summary', { timeoutMs: 3000 });
    if (!r.ok) return { ok: false, message: r.code === 'http_404' ? 'This business has no card yet.' : r.message };
    return { ok: true, asOf: r.as_of, rows: cardRows(r.data) };
  }
  if (!row.summary_url || !row.has_key) return { ok: false, message: 'Waiting for the read-only key (an owner step).' };
  const k = await call<{ secret_enc: string | null }>('card_key', row.slug).catch(() => null);
  if (!k?.secret_enc) return { ok: false, message: 'Waiting for the read-only key (an owner step).' };
  try {
    const key = open(env.keyEnc(), Buffer.from(k.secret_enc, 'base64'), `card-key:${row.slug}`).toString('utf8');
    const r = await fetch(row.summary_url, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' }, signal: AbortSignal.timeout(3000), redirect: 'error', cache: 'no-store' });
    const text = await r.text();
    if (!r.ok) return { ok: false, message: `The business answered ${r.status}.` };
    if (text.length > 65_536) return { ok: false, message: 'The answer was too large.' };
    const j = JSON.parse(text) as { data?: unknown } & Record<string, unknown>;
    const data = j && typeof j === 'object' && 'data' in j && j.data && typeof j.data === 'object' ? j.data : j;
    return { ok: true, asOf: typeof (data as Record<string, unknown>).as_of === 'string' ? String((data as Record<string, unknown>).as_of) : null, rows: cardRows(data) };
  } catch (e) {
    const t = (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError';
    return { ok: false, message: t ? 'The business did not answer within 3 seconds.' : 'The business could not be reached.' };
  }
}
