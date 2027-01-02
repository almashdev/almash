// The minute tick: ONE endpoint, called every minute by the host's scheduler (Vercel cron, GitHub Actions, a systemd
// timer), which runs the jobs that are due. Jobs are listed once with their cadence; this decides which are due for a
// given minute without any state, so two instances never need a lock for it. A job of up to an hour that loses its minute
// comes round soon; `missed` finds the longer ones, which would otherwise wait a whole day.
import { errorText } from './error-text.ts';

export interface Job { name: string; every?: number; dailyAt?: string; weekdays?: number[]; run: (now: Date) => Promise<unknown> }

const minutes = (t: number, offset: number) => Math.floor(t / 60_000) + offset;
/** The minute a job of every N minutes runs on, fixed for its name and the business (REQ-112): with one server for every business,
 *  their 5, 15 and 60 minute jobs would otherwise all start on the same minute. Never more than an hour from where it was. */
export function spreadOf(name: string, every: number, business: string): number {
  if (every <= 1) return 0;
  let h = 2166136261;
  for (const c of `${business}:${name}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h % Math.min(every, 60);
}
export function due(job: Pick<Job, 'every' | 'dailyAt' | 'weekdays'>, now: number, offsetMinutes = 0, shift = 0): boolean {
  const local = new Date(now + offsetMinutes * 60_000);
  if (job.weekdays && !job.weekdays.includes(local.getUTCDay())) return false;
  if (job.dailyAt) { const [h, m] = job.dailyAt.split(':').map(Number); return local.getUTCHours() === h && local.getUTCMinutes() === (m ?? 0); }
  const n = job.every ?? 1;
  return (minutes(now, 0) - shift) % n === 0;
}
/** The jobs that run less than once an hour and whose minute passed between the last tick and this one (a release, a slow tick),
 *  each once. Nothing older than three hours: a job of this morning is not started in the evening. */
export function missed(jobs: readonly Job[], last: number, now: number, offsetMinutes = 0, business?: string): Job[] {
  const m = (t: number) => Math.floor(t / 60_000), from = Math.max(m(last) + 1, m(now) - 180);
  return jobs.filter((j) => {
    if (!j.dailyAt && (j.every ?? 1) <= 60) return false;
    const is = (x: number) => due(j, x * 60_000, offsetMinutes, business ? spreadOf(j.name, j.every ?? 1, business) : 0);
    if (is(m(now))) return false;
    for (let x = from; x < m(now); x++) if (is(x)) return true;
    return false;
  });
}
export interface TickResult { name: string; ok: boolean; error?: string; ms: number }
/** Runs the due jobs one after another; one failing never stops the next. Errors carry their class and a masked message (error-text.ts).
 *  `business` (its slug) spreads the jobs of every N minutes over the minutes; a job with a set time (dailyAt) keeps it.
 *  `late` are the jobs of `missed`, run with the due ones. */
export async function tick(jobs: readonly Job[], now = new Date(), offsetMinutes = 0, business?: string, late: readonly Job[] = []): Promise<TickResult[]> {
  const out: TickResult[] = [];
  for (const j of jobs.filter((x) => late.includes(x) || due(x, now.getTime(), offsetMinutes, business ? spreadOf(x.name, x.every ?? 1, business) : 0))) {
    const t0 = Date.now();
    try { await j.run(now); out.push({ name: j.name, ok: true, ms: Date.now() - t0 }); }
    catch (e) { out.push({ name: j.name, ok: false, error: errorText(e), ms: Date.now() - t0 }); }
  }
  return out;
}
