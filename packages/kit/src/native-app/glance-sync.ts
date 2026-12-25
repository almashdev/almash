// REQ-120: keeps the widget and the Lock Screen and Dynamic Island card of one phone up to date. The app calls `run` when it opens,
// comes to the front, signs in or out, and when an alert reaches it while it is closed. It reads the person's view from the
// brand's server, hands the board to the widget, and starts, changes or ends the one card. The phone's parts (expo-widgets, the
// Firebase token) come in as arguments: nothing here imports them, so an app without them still builds, and Node tests this file.
import { AUTOMATIC, boardProps, boardTimeline, liveKey, liveProps, pickLive, picsOf, staleTime, type Board, type BoardChoice, type BoardProps, type GlanceLook, type GlanceView, type Live, type LiveProps } from '../glance/model.ts';

/** The parts of expo-widgets used here. */
export interface HomeWidget { updateTimeline(e: Array<{ date: Date; props: BoardProps }>): void; updateSnapshot(p: BoardProps): void; getTimeline(): Promise<unknown[]>;
  setConfigurationParameterEnum?(name: string, options?: Array<{ name: string; value: string }>): void }
export interface LiveCard {
  getId(): string; update(p: LiveProps, stale?: Date): Promise<void>; end(policy?: 'default' | 'immediate'): Promise<void>;
  getPushToken(): Promise<string | null>; addPushTokenListener(l: (e: { pushToken: string }) => void): { remove(): void };
}
export interface LiveFactory { start(p: LiveProps, url?: string, stale?: Date): LiveCard; getInstances(): LiveCard[] }

/** What the phone tells the server about itself (app.glance_phone_put adds who). */
export interface GlancePhone { token: string | null; platform: 'ios' | 'android'; app: string; start: string | null; draws: boolean }
/** 'out': nobody is signed in. null: could not be read, so everything stays as it is. */
export type GlanceAnswer = { view: GlanceView; showing: string | null; seen: string[] } | 'out' | null;
/** app.glance_card_put: the card runs, or it is over. */
export type GlanceCard = { token: string } & ({ key: string; activity: string; live: string | null } | { over: 'swiped' | 'done' });

export interface GlanceOptions {
  platform: 'ios' | 'android'; /** the app's version, "1.1.0" */ app: string; look: GlanceLook;
  home: HomeWidget | null; live: LiveFactory | null;
  /** expo-widgets' addPushToStartTokenListener (iOS 17.2) */ onStartToken?: (l: (e: { activityPushToStartToken: string }) => void) => { remove(): void };
  /** the phone's Firebase token, or null */ phone(): Promise<string | null>;
  /** POST the phone, answer the view. A throw counts as null */ read(p: GlancePhone): Promise<GlanceAnswer>;
  card(c: GlanceCard): Promise<unknown>;
  /** the board's pictures, ready to draw (rn/glance/pictures.ts); called with none it forgets them. Without it every row keeps its icon */ pictures?(paths: string[]): Promise<Record<string, string>>;
  /** the app's own error list */ report?(e: unknown, part: string): void;
  now?(): number;
}
/** Not more often than this when the app only came to the front. */
export const GLANCE_GAP_MS = 60_000;
/** The file a picture is kept in: named by its address, so a new photo is read and an old one is not read twice. */
export function picFile(path: string): string {
  let h = 5381;
  for (let i = 0; i < path.length; i++) h = ((h * 33) ^ path.charCodeAt(i)) >>> 0;
  return `glance-${h.toString(36)}-${path.length}.img`;
}
/** The start of a JPEG, PNG or WebP as base64: a page that says "not found" is no picture. */
export const isPicture = (base64: string): boolean => /^(?:\/9j\/|iVBORw0KGgo|UklGR)/.test(base64);
/** A slow picture never holds the widget longer than this: the row shows its icon, and the picture is there the next time. */
export const PICTURES_MS = 6_000;

/** What to do with the card. `running`: how many are on the phone now. Pure. */
export function cardStep(s: { running: number; showing: string | null; seen: readonly string[]; live: readonly Live[]; now: number }): { do: 'none' | 'start' | 'update' | 'end'; card: Live | null; /** the card the server knows of is not on the phone */ swiped: boolean } {
  if (s.running > 0) {
    const l = pickLive(s.live, s.now, s.seen, s.showing);
    return { do: l ? 'update' : 'end', card: l, swiped: false };
  }
  const swiped = s.showing !== null;
  const l = pickLive(s.live, s.now, swiped ? [...s.seen, s.showing!] : s.seen, null);
  return { do: l ? 'start' : 'none', card: l, swiped };
}

export function createGlance(o: GlanceOptions) {
  const now = o.now ?? Date.now;
  const quiet = (part: string) => (e: unknown) => { o.report?.(e, part); return null; };
  let start: string | null = null;
  // false once the phone did not keep the widget's data: a card would then have no drawing code and show as an empty black box
  let draws = true;
  let last = 0, busy: Promise<void> = Promise.resolve(), waiting = false;
  const given = new Set<string>();       // the cards this run started, for a phone with no Firebase token
  let shown: string | null = null;
  const listening = new Set<string>(), sent = new Set<string>();

  async function pictures(boards: Array<Board | null>): Promise<Record<string, string>> {
    if (!o.pictures) return {};
    let t: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<Record<string, string>>((r) => { t = setTimeout(() => r({}), PICTURES_MS); });
    try { return await Promise.race([o.pictures(picsOf(...boards)).catch(() => ({})), late]); } finally { clearTimeout(t); }
  }
  async function hand(board: Board | null, state: BoardProps['state'], at = '', more: readonly BoardChoice[] = []) {
    if (!o.home) return;
    // Edit Widget lists this person's own choices; signed out it lists none
    if (o.platform === 'ios') try { o.home.setConfigurationParameterEnum?.('show', [AUTOMATIC, ...more.map((m) => m.name)].map((name) => ({ name, value: name }))); } catch { /* the list keeps Automatic */ }
    try {
      const p = boardProps(board, state, o.look, at, await pictures([board, ...more.map((m) => m.board)]), more);
      if (o.platform === 'android') { o.home.updateSnapshot(p); return; }
      o.home.updateTimeline(boardTimeline(p, now()));
      // the phone says nothing when it did not keep the data: read back what was just written
      draws = (await o.home.getTimeline()).length > 0;
    } catch (e) { draws = false; o.report?.(e, 'widget'); }
  }
  async function keep(token: string | null, key: string, c: LiveCard) {
    if (!token) return;
    const id = c.getId();
    const post = async (live: string | null) => {
      const once = `${key}|${id}|${live ?? ''}`;
      if (sent.has(once)) return;
      sent.add(once);
      if (await o.card({ token, key, activity: id, live }).then(() => true, quiet('card')) === null) sent.delete(once);
    };
    await post(await c.getPushToken().catch(() => null));
    // Apple gives the card's token a moment after it starts, and may change it
    if (!listening.has(id)) { listening.add(id); c.addPushTokenListener((e) => { if (e.pushToken) void post(e.pushToken); }); }
  }
  async function cards(token: string | null, a: { view: GlanceView; showing: string | null; seen: string[] } | null) {
    if (!o.live) return;
    try {
      const all = o.live.getInstances();
      const drop = (c: LiveCard) => c.end('immediate').catch(() => undefined);
      if (!a || !draws) { await Promise.all(all.map(drop)); shown = null; return; }
      const [first, ...rest] = all;
      await Promise.all(rest.map(drop));
      const t = now();
      const s = cardStep({ running: all.length, showing: a.showing ?? shown, seen: [...a.seen, ...given], live: a.view.live, now: t });
      if (s.swiped && token) await o.card({ token, over: 'swiped' }).catch(quiet('card'));
      if (s.swiped) shown = null;
      if (s.do === 'end' && first) { await drop(first); shown = null; if (token) await o.card({ token, over: 'done' }).catch(quiet('card')); return; }
      if (!s.card) return;
      const props = liveProps(s.card, o.look), stale = new Date(staleTime(s.card, t));
      // no address here: the card's own drawing code carries it, and two on one card is undefined
      const c = s.do === 'update' && first ? (await first.update(props, stale), first) : o.live.start(props, undefined, stale);
      shown = liveKey(s.card); given.add(shown);
      await keep(token, shown, c);
    } catch { /* Live Activities are off in Settings, or an iPhone without them */ }
  }
  async function once() {
    const token = await o.phone().catch(() => null);
    const a = await o.read({ token, platform: o.platform, app: o.app, start, draws }).catch(quiet('glance'));
    if (a === null) return;
    if (a === 'out') { await hand(null, 'out'); await cards(token, null); given.clear(); return; }
    const could = draws;
    await hand(a.view.board, 'in', a.view.at, a.view.more);
    // the server must not start a card on a phone that cannot draw one, and may again on one that now can
    if (could !== draws && token) await o.read({ token, platform: o.platform, app: o.app, start, draws }).catch(quiet('glance'));
    await cards(token, a);
  }
  /** `force`: at once, also when it just ran (signed in or out, an alert, a job started). */
  function run(force = false): Promise<void> {
    if (!force && now() - last < GLANCE_GAP_MS) return busy;
    if (waiting) return busy;            // one is already waiting to start: it will read what is true then
    last = now(); waiting = true;
    busy = busy.then(() => { waiting = false; return once(); }).catch((e) => { o.report?.(e, 'glance'); });
    return busy;
  }
  /** Once, as the app starts: Apple hands over the token that lets the server start a card while the app is closed. */
  function listen(): () => void {
    if (o.platform !== 'ios' || !o.live || !o.onStartToken) return () => undefined;
    try {
      const s = o.onStartToken((e) => { if (e.activityPushToStartToken && e.activityPushToStartToken !== start) { start = e.activityPushToStartToken; void run(true); } });
      return () => s.remove();
    } catch { return () => undefined; }  // before iOS 17.2
  }
  return { run, listen };
}
export type Glance = ReturnType<typeof createGlance>;

/** The app icon's long-press menu: four at most, for the first of the person's roles that has a list. `path` is a page the app opens. */
export interface QuickAction { id: string; title: string; subtitle?: string; /** an SF Symbol */ symbol: string; path: string }
export type QuickItem = { id: string; title: string; subtitle: string | null; icon: string | null; params: { path: string } };
export function quickItems(byRole: ReadonlyArray<readonly [role: string, actions: readonly QuickAction[]]>, roles: readonly string[], platform: 'ios' | 'android'): QuickItem[] {
  const list = byRole.find(([r]) => roles.includes(r))?.[1] ?? byRole.find(([r]) => r === 'public')?.[1] ?? [];
  // Android names a picture inside the app, not an SF Symbol: none there
  return list.slice(0, 4).map((a) => ({ id: a.id, title: a.title, subtitle: a.subtitle ?? null, icon: platform === 'ios' ? `symbol:${a.symbol}` : null, params: { path: a.path } }));
}
/** The page of a tapped action, or null. */
export const quickPath = (a: { params?: Record<string, unknown> | null } | null | undefined): string | null =>
  typeof a?.params?.path === 'string' && /^\/(?![\/\\])/.test(a.params.path) ? a.params.path : null;
