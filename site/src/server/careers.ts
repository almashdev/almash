import 'server-only';
import { cache } from 'react';
import { LastGood } from '@kit/platform/last-good.ts';
import { DEFAULT_RULES, type GateRules, type Role } from '@/features/careers/roles';
import { call } from './db';
import { forgetGone } from './gone';
import { hubGet } from './hub';

// Careers read the site's copy of the hub's open roles (synced every few minutes by the tick), so a page never waits on
// the hub. A role the hub paused or filled is "gone": its pages answer 410.
export interface Careers { roles: Role[]; gone: string[]; as_of: string | null }
const last = new LastGood<Careers>();
export const careers = cache(async (): Promise<Careers> => (await last.get('c', () => call<Careers>('careers_roles')))?.data ?? { roles: [], gone: [], as_of: null });

export const gateRules = cache(async (): Promise<GateRules> => {
  try {
    const [on, min, idx] = await Promise.all([call<boolean>('setting_on', 'place_quality_gate'), call<string | null>('setting_text', 'seo_min_facts'), call<boolean>('setting_on', 'seo_index_careers')]);
    // with the family's index switch off nothing passes; with the gate off every real page passes
    return idx ? { ...DEFAULT_RULES, on, minFacts: Number(min) || DEFAULT_RULES.minFacts } : { ...DEFAULT_RULES, on: true, minFacts: 9999 };
  } catch { return DEFAULT_RULES; }
});

/** The tick's careers step: the hub's public feed replaces the copy. */
export async function syncCareers(): Promise<number> {
  const r = await hubGet<{ roles: unknown[] }>('/api/careers/roles');
  if (!r.ok || !Array.isArray(r.data?.roles)) { await call('careers_sync_failed', r.ok ? 'bad feed' : r.code); throw new Error('careers feed'); }
  const n = await call<number>('careers_apply_feed', r.data.roles as never);
  forgetGone();
  return n;
}
