import { call, json } from '../db/repo.ts';
import { syncOnce, type PlanItem, type SyncDeps } from '../sync/worker.ts';
import { callBusiness } from './bizclient.ts';
import { rotateSigningKeys } from './keys.ts';
import { env } from './env.ts';

// The hub's own timers, started once per Node process by src/instrumentation.ts (no pg_cron, no GitHub schedule: D9):
//   every 30 seconds  the sync of every business (D6)
//   every minute      housekeeping, the missing-backup watch, the signing-key rotation check
const deps: SyncDeps = {
  plan: () => call<PlanItem[]>('sync_plan'),
  get: async (b, p) => {
    const r = await callBusiness(b, 'GET', p);
    return r.ok ? { ok: true, data: r.data, next_cursor: r.next_cursor } : { ok: false, code: r.code, message: r.message };
  },
  apply: {
    changes: (b, d, c) => call('sync_changes', b, json(d), c),
    money: (b, rows) => call('sync_money', b, json(rows)),
    meta: (b, m) => call('sync_meta', b, json(m)),
    customers: (b, rows, c) => call('sync_customers', b, json(rows), c)
  },
  failed: (b, s, e) => call('sync_failed', b, s, e),
  today: () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())
};

type State = { started: boolean; syncing: boolean; minute: boolean };
const g = globalThis as unknown as { __hubTick?: State };

async function syncTick(s: State) {
  if (s.syncing) return;               // a slow round never overlaps the next one
  s.syncing = true;
  try { await syncOnce(deps); } catch (e) { console.error('[hub] sync tick failed', (e as Error).message); } finally { s.syncing = false; }
}

async function minuteTick(s: State) {
  if (s.minute) return;
  s.minute = true;
  try {
    await call('tick_clean');
    await call('voice_clean');
    await call('jobs_watch');
    await call('onboarding_nudges');
    await rotateSigningKeys();
  } catch (e) { console.error('[hub] minute tick failed', (e as Error).message); } finally { s.minute = false; }
}

export function startTicks(): void {
  const s = (g.__hubTick ??= { started: false, syncing: false, minute: false });
  if (s.started || env.syncOff() || !process.env.DATABASE_URL) return;
  s.started = true;
  setInterval(() => void syncTick(s), 30_000).unref();
  setInterval(() => void minuteTick(s), 60_000).unref();
  setTimeout(() => { void minuteTick(s); void syncTick(s); }, 2_000).unref();
}
