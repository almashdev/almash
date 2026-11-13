// The hiring pipeline across the businesses, one stage per person, in the order the owner reads it (adapted from the
// shared staff-onboarding pipeline): Applied > Screening > Interview > Offer > Onboarding (hired, no second factor
// yet) > Onboarded. Declined and withdrawn leave the pipeline. Pure: the page and the unit test share it.
export type Stage = 'applied' | 'screen' | 'interview' | 'offer' | 'onboarding' | 'onboarded';
export const STAGES: ReadonlyArray<{ key: Stage; label: string; hint: string }> = [
  { key: 'applied', label: 'Applied', hint: 'New candidates. Screen or decline.' },
  { key: 'screen', label: 'Screening', hint: 'Checking the basics: availability, pay, references.' },
  { key: 'interview', label: 'Interview', hint: 'Booked or done; score them and decide.' },
  { key: 'offer', label: 'Offer', hint: 'Offered. The owner presses Hire when they accept.' },
  { key: 'onboarding', label: 'Onboarding', hint: 'Hired: they sign in with the setup password and set up their authenticator.' },
  { key: 'onboarded', label: 'Onboarded', hint: 'Signed in with a second factor; their role is live in the business.' }
];
export interface Candidate { id: string; stage: string; staff_id: string | null; enrolled: boolean | null; staff_status: string | null; created_at: string }

export function stageOf(c: Candidate): Stage | null {
  if (c.stage === 'declined' || c.stage === 'withdrawn') return null;
  if (c.stage === 'hired') return c.enrolled && c.staff_status === 'active' ? 'onboarded' : 'onboarding';
  return (['applied', 'screen', 'interview', 'offer'] as const).find((s) => s === c.stage) ?? null;
}

export function groupPipeline<T extends Candidate>(rows: T[]): { by: Record<Stage, T[]>; counts: Record<Stage, number>; out: T[] } {
  const by = Object.fromEntries(STAGES.map((s) => [s.key, [] as T[]])) as Record<Stage, T[]>;
  const out: T[] = [];
  for (const r of rows) { const k = stageOf(r); if (k) by[k].push(r); else out.push(r); }
  return { by, counts: Object.fromEntries(STAGES.map((s) => [s.key, by[s.key].length])) as Record<Stage, number>, out };
}
