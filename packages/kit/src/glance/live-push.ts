// REQ-120: starts, changes and ends the Lock Screen and Dynamic Island card while the app is closed. Firebase sends it (push/fcm.ts),
// because Firebase already holds Apple's push key: no second secret. The minute tick calls runLive with four functions of the
// brand's server: the phones to look at, the view of a person (read on the server, never through the signed-in portal, which
// counts as the person's own activity), the send, and the record. A phone gets a card once: the database keeps every card it
// was given (sql/glance.sql.tmpl), so one that was swiped away stays away.
import type { FcmLive, FcmOutcome } from '../push/fcm.ts';
import { atLeast, liveKey, LIVE_HOURS, liveProps, pickLive, staleTime, type GlanceLook, type GlanceView } from './model.ts';

/** The one Live Activity of the app: the name the app registers its drawing code under (native-app/rn/glance/live-ios.tsx). */
export const LIVE_NAME = 'Live';
/** Apple refuses a larger one. */
export const LIVE_BYTES = 4096;
/** One tick starts no more sends after this long. */
export const LIVE_BUDGET_MS = 20_000;

/** A phone to look at (app.glance_due). */
export interface LivePhone {
  /** the phone's Firebase token */ token: string; who: string; /** the app's version */ app: string | null;
  /** Apple's push-to-start token (iOS 17.2) */ start: string | null;
  /** Apple's token of the running card, when it started, what it is about, what it last said */
  activity: string | null; activity_at: string | null; key: string | null; hash: string | null;
  /** every card this phone was given */ seen: string[];
}
export type LiveEvent = 'start' | 'update' | 'end';
export interface LivePlan { event: LiveEvent; key: string; hash: string; live: string; payload: Record<string, unknown> }
export interface LiveConfig { look: GlanceLook; /** the first app version that can draw a card */ minApp: string }
export interface LiveResult { token: string; event: LiveEvent; key: string; hash: string; outcome: FcmOutcome['outcome']; error?: string }

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

/** What to send to one phone now, or null for nothing. Pure. */
export function planLive(p: LivePhone, view: GlanceView, now: number, cfg: LiveConfig): LivePlan | null {
  // an app with no version, or one that cannot draw a card, would leave an empty black box
  if (!atLeast(p.app, cfg.minApp)) return null;
  const sec = Math.floor(now / 1000);
  const startedAt = p.activity_at ? Date.parse(p.activity_at) : NaN;
  const running = p.activity && now - startedAt < LIVE_HOURS * 3600_000 ? p.activity : null;
  const l = pickLive(view.live, now, p.seen, running ? p.key : null);
  const state = (props: unknown) => ({ name: LIVE_NAME, props: JSON.stringify(props) });
  if (!l) return running ? { event: 'end', key: p.key ?? '', hash: '', live: running, payload: { aps: { timestamp: sec, event: 'end', 'dismissal-date': sec, 'content-state': state({}) } } } : null;
  const props = liveProps(l, cfg.look);
  const hash = JSON.stringify(props), key = liveKey(l);
  if (running) {
    if (hash === p.hash) return null;
    return fit({ event: 'update', key, hash, live: running, payload: { aps: { timestamp: sec, event: 'update', 'stale-date': Math.floor(staleTime(l, now, startedAt) / 1000), 'content-state': state(props) } } });
  }
  // a card we started and the phone has not answered about yet: it is on the screen, and a second one would leave it there with no way to end it
  const unanswered = p.key && !p.activity && now - startedAt < LIVE_HOURS * 3600_000;
  if (!p.start || unanswered) return null;
  // the alert is what the phone says as the card appears; input-push-token asks iOS 18 for the card's own token, which later changes it
  return fit({ event: 'start', key, hash, live: p.start, payload: { aps: { timestamp: sec, event: 'start', 'stale-date': Math.floor(staleTime(l, now) / 1000), 'content-state': state(props),
    'attributes-type': 'LiveActivityAttributes', attributes: {}, 'input-push-token': 1, alert: { title: l.title, body: l.step || l.short } } } });
}
const fit = (p: LivePlan): LivePlan | null => (bytes(p.payload) <= LIVE_BYTES ? p : null);

export interface LiveDeps {
  /** app.glance_due: claims the phones, so two ticks never send the same card */ due(limit: number): Promise<LivePhone[]>;
  /** the person's view, already through safeGlance; it throws when a part cannot be read, so a card is left as it is rather than ended */ view(who: string): Promise<GlanceView>;
  send(d: FcmLive): Promise<FcmOutcome>;
  /** app.glance_result */ done(r: LiveResult[]): Promise<unknown>;
}
export async function runLive(deps: LiveDeps, cfg: LiveConfig, now: number = Date.now(), limit = 100): Promise<{ due: number; started: number; updated: number; ended: number; failed: number }> {
  const phones = await deps.due(limit);
  const views = new Map<string, Promise<GlanceView | null>>();
  const out: LiveResult[] = [];
  const one = async (p: LivePhone) => {
    if (!atLeast(p.app, cfg.minApp)) return;
    if (!views.has(p.who)) views.set(p.who, deps.view(p.who).catch(() => null));
    const v = await views.get(p.who)!;
    const plan = v && planLive(p, v, now, cfg);
    if (!plan) return;
    const r = await deps.send({ token: p.token, live: plan.live, payload: plan.payload });
    out.push({ token: p.token, event: plan.event, key: plan.key, hash: plan.hash, outcome: r.outcome, ...(r.error ? { error: r.error } : {}) });
  };
  // ten at a time, and no new ten after 20 seconds: a push service that does not answer must not hold the minute tick. The rest is looked at again in 5 minutes
  const until = Date.now() + LIVE_BUDGET_MS;
  for (let i = 0; i < phones.length && Date.now() < until; i += 10) await Promise.all(phones.slice(i, i + 10).map(one));
  if (out.length) await deps.done(out);
  const n = (e: LiveEvent) => out.filter((r) => r.event === e && r.outcome === 'sent').length;
  return { due: phones.length, started: n('start'), updated: n('update'), ended: n('end'), failed: out.filter((r) => r.outcome !== 'sent').length };
}
