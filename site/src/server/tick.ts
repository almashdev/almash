import 'server-only';
import { tick, type Job, type TickResult } from '@kit/platform/tick.ts';
import { TEMPLATES } from '@/emails/templates';
import { gscSync } from '@/integrations/search';
import { indexNowSubmit } from '@kit/seo/indexnow.ts';
import { syncCareers } from './careers';
import { runNotes } from './notes';
import { indexablePages } from './pages';
import { call } from './db';
import { asQueued, render, sendDue } from './email';
import { env } from './env';

// The minute tick (kit/platform): the jobs with their cadence, run by the server's own timer (src/instrumentation.ts)
// or by POST /api/tick from the host scheduler. Each run is recorded; three failures in a row raise an alert.
interface Changed { code: string; title: string; detail: string | null; url: string | null; cleared: boolean }

async function watchdog(): Promise<void> {
  const w = await call<{ changed: Changed[]; staff: string[] }>('watchdog');
  for (const a of w.changed) {
    const url = `${env.origin()}${a.url ?? '/staff'}`;
    const def = a.cleared ? TEMPLATES.staff_site_recovered({ title: a.title, url })
      : a.code.startsWith('job_') ? TEMPLATES.staff_job_failed({ job: a.code.slice(4), error: a.detail ?? '', url }) : TEMPLATES.staff_site_alert({ title: a.title, detail: a.detail, url });
    const mail = await render(def, 'staff');
    const template = a.cleared ? 'staff_site_recovered' : a.code.startsWith('job_') ? 'staff_job_failed' : 'staff_site_alert';
    for (const to of w.staff) await call('outbox_queue', asQueued(mail, template, to));
  }
}

/** Search Console, once a day (the database holds the gate): the pages inspected are this site's own sitemap paths. */
async function syncSearchConsole(): Promise<void> {
  await gscSync({ begin: async () => call<{ due: boolean }>('gsc_sync_begin', JSON.stringify((await indexablePages()).map((p) => ({ path: p.path })))), finish: (p) => call('gsc_sync_finish', JSON.stringify(p)) });
}

/** New and changed pages are announced to Bing and the other IndexNow engines (0027). Only the open site on https sends. */
async function announce(): Promise<void> {
  if (env.closed() || !env.origin().startsWith('https://')) return;
  const pages = JSON.stringify((await indexablePages()).map((p) => ({ path: p.path, lastmod: p.lastmod })));
  const due = await call<string[]>('indexnow_due', pages);
  if (!due.length) return;
  await indexNowSubmit(env.origin(), await call<string>('indexnow_key'), due);
  await call('indexnow_sent', pages, due);
}

const JOBS: readonly Job[] = [
  { name: 'careers', every: 5, run: () => syncCareers() },
  { name: 'watchdog', every: 5, run: () => watchdog() },
  { name: 'outbox', every: 1, run: () => sendDue() },
  { name: 'chat_close', every: 1, run: () => call('job_chat_auto_close') },
  { name: 'gsc', every: 30, run: syncSearchConsole },
  { name: 'indexnow', every: 60, run: announce },
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'housekeeping', every: 60, run: () => call('housekeeping') },
  { name: 'visit_purge', every: 1440, run: () => call('visit_live_purge') }
];

const g = globalThis as unknown as { __siteTick?: { started: boolean; running: boolean } };
export async function runTick(now = new Date(), all = false): Promise<TickResult[]> {
  const s = (g.__siteTick ??= { started: false, running: false });
  if (s.running) return [];
  s.running = true;
  try {
    const results = await tick(all ? JOBS.map((j) => ({ ...j, every: 1 })) : JOBS, now);
    for (const r of results) await call('job_ran', r.name, r.ok, r.error ?? null, r.ms).catch(() => undefined);
    return results;
  } finally { s.running = false; }
}

export function startTicks(): void {
  const s = (g.__siteTick ??= { started: false, running: false });
  if (s.started || process.env.SITE_TICK === 'off' || !process.env.DATABASE_URL) return;
  s.started = true;
  setInterval(() => void runTick().catch((e) => console.error('[site] tick failed', (e as Error).name)), 60_000).unref();
  setTimeout(() => void runTick(new Date(), true).catch(() => undefined), 3_000).unref();
}
