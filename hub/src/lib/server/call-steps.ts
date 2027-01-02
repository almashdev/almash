import { call, json } from '../db/repo.ts';
import { callBusiness, type BizResult } from './bizclient.ts';

// What was agreed in an answered call goes to the one business that knows the caller (0065). The database says which are due and
// holds every rule; this posts them. Logs carry the call's id, never the number or the words.
export interface StepDue { id: string; claim: string; business: string; phone: string; ended_at: string; summary: string | null; steps: string[] }
type Post = (business: string, path: string, body: unknown, key: string) => Promise<BizResult>;

/** What the business said, for app.call_step_done. No such route, or no key, means that it is not ready yet: no fault. */
export async function postSteps(post: Post, s: StepDue): Promise<Record<string, unknown>> {
  const r = await post(s.business, '/calls/steps', { event_id: s.id, phone: s.phone, ended_at: s.ended_at, summary: s.summary, steps: s.steps }, s.id);
  const own = { id: s.id, claim: s.claim };
  if (!r.ok) return { ...own, error: r.status === 404 || r.code === 'no_key' ? 'not_deployed' : r.code };
  const a = (r.data ?? {}) as { taken?: unknown; why?: unknown };
  return { ...own, taken: a.taken === true, why: typeof a.why === 'string' ? a.why : null };
}

/** The minute step. One call that fails is taken again later and never stops the others. */
export async function runCallSteps(): Promise<void> {
  for (const s of await call<StepDue[]>('call_step_due', 10)) {
    try {
      const a = await postSteps((b, p, body, idempotencyKey) => callBusiness(b, 'POST', p, { body, idempotencyKey }), s);
      if (a.error && a.error !== 'not_deployed') console.warn('[hub] the steps of a call wait:', s.id, s.business, a.error);
      await call('call_step_done', json(a));
    } catch (e) { console.error('[hub] the steps of a call were not handled', s.id, (e as Error).message); }
  }
}
