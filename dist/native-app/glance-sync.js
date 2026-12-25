// REQ-120: keeps the widget and the Lock Screen and Dynamic Island card of one phone up to date. The app calls `run` when it opens,
// comes to the front, signs in or out, and when an alert reaches it while it is closed. It reads the person's view from the
// brand's server, hands the board to the widget, and starts, changes or ends the one card. The phone's parts (expo-widgets, the
// Firebase token) come in as arguments: nothing here imports them, so an app without them still builds, and Node tests this file.
import { AUTOMATIC, boardProps, boardTimeline, liveKey, liveProps, pickLive, picsOf, staleTime } from "../glance/model.js";
/** Not more often than this when the app only came to the front. */
export const GLANCE_GAP_MS = 60_000;
/** The file a picture is kept in: named by its address, so a new photo is read and an old one is not read twice. */
export function picFile(path) {
    let h = 5381;
    for (let i = 0; i < path.length; i++)
        h = ((h * 33) ^ path.charCodeAt(i)) >>> 0;
    return `glance-${h.toString(36)}-${path.length}.img`;
}
/** The start of a JPEG, PNG or WebP as base64: a page that says "not found" is no picture. */
export const isPicture = (base64) => /^(?:\/9j\/|iVBORw0KGgo|UklGR)/.test(base64);
/** A slow picture never holds the widget longer than this: the row shows its icon, and the picture is there the next time. */
export const PICTURES_MS = 6_000;
/** What to do with the card. `running`: how many are on the phone now. Pure. */
export function cardStep(s) {
    if (s.running > 0) {
        const l = pickLive(s.live, s.now, s.seen, s.showing);
        return { do: l ? 'update' : 'end', card: l, swiped: false };
    }
    const swiped = s.showing !== null;
    const l = pickLive(s.live, s.now, swiped ? [...s.seen, s.showing] : s.seen, null);
    return { do: l ? 'start' : 'none', card: l, swiped };
}
export function createGlance(o) {
    const now = o.now ?? Date.now;
    const quiet = (part) => (e) => { o.report?.(e, part); return null; };
    let start = null;
    // false once the phone did not keep the widget's data: a card would then have no drawing code and show as an empty black box
    let draws = true;
    let last = 0, busy = Promise.resolve(), waiting = false;
    const given = new Set(); // the cards this run started, for a phone with no Firebase token
    let shown = null;
    const listening = new Set(), sent = new Set();
    async function pictures(boards) {
        if (!o.pictures)
            return {};
        let t;
        const late = new Promise((r) => { t = setTimeout(() => r({}), PICTURES_MS); });
        try {
            return await Promise.race([o.pictures(picsOf(...boards)).catch(() => ({})), late]);
        }
        finally {
            clearTimeout(t);
        }
    }
    async function hand(board, state, at = '', more = []) {
        if (!o.home)
            return;
        // Edit Widget lists this person's own choices; signed out it lists none
        if (o.platform === 'ios')
            try {
                o.home.setConfigurationParameterEnum?.('show', [AUTOMATIC, ...more.map((m) => m.name)].map((name) => ({ name, value: name })));
            }
            catch { /* the list keeps Automatic */ }
        try {
            const p = boardProps(board, state, o.look, at, await pictures([board, ...more.map((m) => m.board)]), more);
            if (o.platform === 'android') {
                o.home.updateSnapshot(p);
                return;
            }
            o.home.updateTimeline(boardTimeline(p, now()));
            // the phone says nothing when it did not keep the data: read back what was just written
            draws = (await o.home.getTimeline()).length > 0;
        }
        catch (e) {
            draws = false;
            o.report?.(e, 'widget');
        }
    }
    async function keep(token, key, c) {
        if (!token)
            return;
        const id = c.getId();
        const post = async (live) => {
            const once = `${key}|${id}|${live ?? ''}`;
            if (sent.has(once))
                return;
            sent.add(once);
            if (await o.card({ token, key, activity: id, live }).then(() => true, quiet('card')) === null)
                sent.delete(once);
        };
        await post(await c.getPushToken().catch(() => null));
        // Apple gives the card's token a moment after it starts, and may change it
        if (!listening.has(id)) {
            listening.add(id);
            c.addPushTokenListener((e) => { if (e.pushToken)
                void post(e.pushToken); });
        }
    }
    async function cards(token, a) {
        if (!o.live)
            return;
        try {
            const all = o.live.getInstances();
            const drop = (c) => c.end('immediate').catch(() => undefined);
            if (!a || !draws) {
                await Promise.all(all.map(drop));
                shown = null;
                return;
            }
            const [first, ...rest] = all;
            await Promise.all(rest.map(drop));
            const t = now();
            const s = cardStep({ running: all.length, showing: a.showing ?? shown, seen: [...a.seen, ...given], live: a.view.live, now: t });
            if (s.swiped && token)
                await o.card({ token, over: 'swiped' }).catch(quiet('card'));
            if (s.swiped)
                shown = null;
            if (s.do === 'end' && first) {
                await drop(first);
                shown = null;
                if (token)
                    await o.card({ token, over: 'done' }).catch(quiet('card'));
                return;
            }
            if (!s.card)
                return;
            const props = liveProps(s.card, o.look), stale = new Date(staleTime(s.card, t));
            // no address here: the card's own drawing code carries it, and two on one card is undefined
            const c = s.do === 'update' && first ? (await first.update(props, stale), first) : o.live.start(props, undefined, stale);
            shown = liveKey(s.card);
            given.add(shown);
            await keep(token, shown, c);
        }
        catch { /* Live Activities are off in Settings, or an iPhone without them */ }
    }
    async function once() {
        const token = await o.phone().catch(() => null);
        const a = await o.read({ token, platform: o.platform, app: o.app, start, draws }).catch(quiet('glance'));
        if (a === null)
            return;
        if (a === 'out') {
            await hand(null, 'out');
            await cards(token, null);
            given.clear();
            return;
        }
        const could = draws;
        await hand(a.view.board, 'in', a.view.at, a.view.more);
        // the server must not start a card on a phone that cannot draw one, and may again on one that now can
        if (could !== draws && token)
            await o.read({ token, platform: o.platform, app: o.app, start, draws }).catch(quiet('glance'));
        await cards(token, a);
    }
    /** `force`: at once, also when it just ran (signed in or out, an alert, a job started). */
    function run(force = false) {
        if (!force && now() - last < GLANCE_GAP_MS)
            return busy;
        if (waiting)
            return busy; // one is already waiting to start: it will read what is true then
        last = now();
        waiting = true;
        busy = busy.then(() => { waiting = false; return once(); }).catch((e) => { o.report?.(e, 'glance'); });
        return busy;
    }
    /** Once, as the app starts: Apple hands over the token that lets the server start a card while the app is closed. */
    function listen() {
        if (o.platform !== 'ios' || !o.live || !o.onStartToken)
            return () => undefined;
        try {
            const s = o.onStartToken((e) => { if (e.activityPushToStartToken && e.activityPushToStartToken !== start) {
                start = e.activityPushToStartToken;
                void run(true);
            } });
            return () => s.remove();
        }
        catch {
            return () => undefined;
        } // before iOS 17.2
    }
    return { run, listen };
}
export function quickItems(byRole, roles, platform) {
    const list = byRole.find(([r]) => roles.includes(r))?.[1] ?? byRole.find(([r]) => r === 'public')?.[1] ?? [];
    // Android names a picture inside the app, not an SF Symbol: none there
    return list.slice(0, 4).map((a) => ({ id: a.id, title: a.title, subtitle: a.subtitle ?? null, icon: platform === 'ios' ? `symbol:${a.symbol}` : null, params: { path: a.path } }));
}
/** The page of a tapped action, or null. */
export const quickPath = (a) => typeof a?.params?.path === 'string' && /^\/(?![\/\\])/.test(a.params.path) ? a.params.path : null;
