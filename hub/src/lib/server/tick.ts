import { call, json } from '../db/repo.ts';
import { syncOnce, type PlanItem, type SyncDeps } from '../sync/worker.ts';
import { callBusiness } from './bizclient.ts';
import { tellBusinesses } from './push.ts';
import { rotateSigningKeys } from './keys.ts';
import { env } from './env.ts';
import { calls } from './meet.ts';
import { digests, sendCustomerMail, mailWatch, sendStaffAlerts } from './notify.ts';
import { quoMinute } from './quo.ts';
import { isoDay } from '../../../../packages/kit/src/time/clock.ts';
import { runMissedCalls } from './missed-calls.ts';
import { runCallSteps } from './call-steps.ts';
import { whatsappMinute } from './whatsapp.ts';
import { growthReads } from './growth-read.ts';
import { foundReads } from './found-read.ts';
import { offerPages } from './offer-pages.ts';
import { pushTextStops } from './text-stops.ts';
import { paymentPages } from './payment-pages.ts';
import { readWaiting } from './waiting.ts';
import { readMilestones } from './milestones.ts';
import { runSteps, type Step } from '../tick-steps.ts';

// The hub's own timers, started once per Node process by src/instrumentation.ts (no pg_cron, no GitHub schedule: D9):
//   every 30 seconds  the sync of every business (D6)
//   every minute      customer sign-in codes that did not leave at once (0033), housekeeping, the missing-backup watch, the signing-key rotation check, the one digest per person,
//                     the staff meeting (visitors copy, calendar invites, the deck), the staff email outbox and the phone alerts,
//                     and Quo (0018): the webhook's first registration and every caller saved as a Quo contact,
//                     missed calls and voicemails that are due (0037),
//                     what was agreed in an answered call, to the business that knows the caller (0065),
//                     a WhatsApp nobody received, as a text (0068),
//                     a change to staff access that a business has not confirmed yet (0069),
//                     the numbers on STOP to every business on the line (0042),
//                     interview reminders and the candidates who did not come (0057),
//                     the holiday greeting to the team (0067),
//                     the reply watch (0028): one To do for a text nobody answered in its window,
//                     a fault the server reports, told to the owner (0059),
//                     every person who waits in any business, with an email to the owner for each new one (0047),
//                     the visitors now and requests today of every business, with an email at each milestone (0048),
//                     the health of each business (0035, every 5 minutes; every minute while one is down),
//                     and growth (0030): once a day per business from 9:00 Toronto, its listings, promos and their To dos,
//                     and the pages that carry a listing or a link, each read once a week (0041),
//                     and each business's own site read as a crawler once a week, with the AI questions that are late (0051)
const deps: SyncDeps = {
  plan: () => call<PlanItem[]>('sync_plan'),
  get: async (b, p) => {
    const r = await callBusiness(b, 'GET', p);
    return r.ok ? { ok: true, data: r.data, next_cursor: r.next_cursor } : { ok: false, code: r.code, message: r.message };
  },
  apply: {
    changes: async (b, d, c) => {
      await call('sync_changes', b, json(d), c);
      // the bridge's approvals ride on the same call (0015); a business without the bridge sends none and keeps none
      const ap = (d as { approvals?: unknown } | null)?.approvals;
      if (Array.isArray(ap)) await call('sync_approvals', b, json(ap));
    },
    money: (b, rows, c) => call('sync_money', b, json(rows), c),
    meta: (b, m) => call('sync_meta', b, json(m)),
    customers: (b, rows, c) => call('sync_customers', b, json(rows), c)
  },
  failed: (b, s, e) => call('sync_failed', b, s, e),
  today: () => isoDay()
};

/** Asks each business that is due whether it is up, and keeps the answer (0035): the health line on Today. */
async function healthMinute() {
  const due = await call<string[]>('health_due');
  await Promise.all(due.map(async (b) => {
    const r = await callBusiness<{ ok?: boolean; version?: unknown; schema?: unknown; db_schema?: unknown }>(b, 'GET', '/health', { timeoutMs: 5000 });
    const text = (v: unknown) => (v === undefined || v === null ? undefined : String(v));
    await call('health_save', b, r.ok && r.data?.ok !== false, json(r.ok ? { version: text(r.data?.version), schema: text(r.data?.schema), db_schema: text(r.data?.db_schema), message: 'It answered, and says it is not well.' } : { message: r.message }));
  }));
}

type State = { started: boolean; syncing: boolean; minute: boolean };
const g = globalThis as unknown as { __hubTick?: State };

async function syncTick(s: State) {
  if (s.syncing) return;               // a slow round never overlaps the next one
  s.syncing = true;
  try { await syncOnce(deps); } catch (e) { console.error('[hub] sync tick failed', (e as Error).message); } finally { s.syncing = false; }
}

// Each step runs by itself: one that fails or hangs never stops the ones after it, and its last good run is recorded (0044).
const db = (name: string): Step => ({ name, run: () => call(name) });
const STEPS: readonly Step[] = [
  { name: 'customer_mail', run: () => sendCustomerMail() },   // first: a waiting sign-in code is held up by nothing below
  { name: 'missed_calls', run: runMissedCalls },              // then a missed caller who needs somebody now
  { name: 'call_steps', run: runCallSteps },                  // what a person of ours agreed in a call goes to an agent
  { name: 'whatsapp', run: whatsappMinute },
  { name: 'staff_told', run: () => tellBusinesses() },
  { name: 'text_stops', run: pushTextStops },
  db('tick_clean'), db('voice_clean'), db('person_calls_close'), db('jobs_watch'), db('onboarding_nudges'), db('staff_details_ask'), db('team_greet'), db('meeting_sweep'), { name: 'interview_watch', run: () => call('interview_watch', calls().provider !== 'off') },
  db('reply_watch'), db('reply_late_watch'), db('server_alert_tell'), db('growth_tick'), db('found_tick'),
  { name: 'waiting', run: readWaiting },                     // before staff_alerts, which sends its email in the same minute
  { name: 'milestones', run: readMilestones },               // before staff_alerts, which sends its email in the same minute
  { name: 'signing_keys', run: rotateSigningKeys },
  { name: 'digests', run: digests },
  { name: 'staff_alerts', run: () => sendStaffAlerts() },
  { name: 'mail_watch', run: mailWatch },
  { name: 'health', run: healthMinute },
  { name: 'quo', run: quoMinute },
  { name: 'payment_pages', run: paymentPages },
  { name: 'growth_reads', run: growthReads },
  { name: 'found_reads', run: foundReads },
  { name: 'offer_pages', run: offerPages }
];

async function minuteTick(s: State) {
  if (s.minute) return;
  s.minute = true;
  try {
    const ran = await runSteps(STEPS);
    for (const r of ran) if (!r.ok) console.error(`[hub] minute job, ${r.name} failed:`, r.error);
    await call('tick_ran', json(ran));
  } catch (e) { console.error('[hub] the minute job was not recorded', (e as Error).message); } finally { s.minute = false; }
}

export function startTicks(): void {
  const s = (g.__hubTick ??= { started: false, syncing: false, minute: false });
  if (s.started || env.syncOff() || !process.env.DATABASE_URL) return;
  s.started = true;
  setInterval(() => void syncTick(s), 30_000).unref();
  setInterval(() => void minuteTick(s), 60_000).unref();
  setTimeout(() => { void minuteTick(s); void syncTick(s); }, 2_000).unref();
}
