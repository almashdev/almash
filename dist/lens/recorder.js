'use client';
// Lens: the recorder. The brand starts it once from its public layout with `startLens({ consent })`, where consent() is true
// only after the visitor accepted analytics in the cookie notice; a later yes is heard from the `almash:consent` event. It
// runs on public pages only (model.ts lensSkip plus the brand's `skip`). It keeps where people click (and the kind of element,
// never its text), rage clicks (three clicks within a second and 40 pixels), dead clicks (a click on something that looks
// clickable that gets no answer within 0.7 seconds), how far down they read, and a replay track of cursor and scroll. A
// masked copy of the page (snapshot.ts) goes only for a sampled session, a page where something went wrong, a page with no
// copy yet, and while a staff member watches that visitor live (a poll every 8 seconds while the tab is shown, slower when
// idle; a frame every 2 seconds only while watched). Nothing a person types is read. The id is per tab (sessionStorage):
// no cookie. When the visitor takes the yes back (`almash:consent` with consent() false) the view in hand is dropped and
// nothing more is recorded or sent.
import { poller } from "../live/poll.js";
import { storedPath } from "../track/shared.js";
import { createRage, lensSkip, MAX_Z_CHARS } from "./model.js";
import { packHtml, snapshotHtml } from "./snapshot.js";
const POLL_MS = 8000, LIVE_MS = 2000, FLUSH_MS = 6000, SETTLE_MS = 2000, DEAD_MS = 700;
const INTERACTIVE = 'a[href],button,input,select,textarea,summary,label,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[tabindex]';
let opt = null;
let cur = null;
/** the page before this one was opened by a private link (its address holds a key) */
let wasPrivate = false;
let on = true, rec = false, watched = false, firstView = true;
let flushT;
let liveT;
let pollT;
let lastHash = '';
let lastMove = 0, lastScroll = 0;
let pos = { cx: 0, cy: 0 };
let responded = 0;
const rage = createRage();
function sessionId() {
    try {
        const k = 'ak-lens-sid';
        const v = sessionStorage.getItem(k);
        if (v)
            return v;
        const n = crypto.randomUUID();
        sessionStorage.setItem(k, n);
        return n;
    }
    catch {
        return (fallbackSid ??= crypto.randomUUID());
    }
}
let fallbackSid;
const allowed = () => Boolean(opt && on && opt.consent());
const docH = () => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);
const docW = () => Math.max(document.documentElement.clientWidth, 1);
const depthNow = () => Math.min(100, Math.round(((scrollY + innerHeight) / Math.max(docH(), 1)) * 100));
function selOf(el) {
    const id = el.getAttribute('data-testid');
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter((c) => c && !/^(is-|fx-|js-)/.test(c)).slice(0, 2).join('.') : '';
    return (el.tagName.toLowerCase() + (id ? `[${id}]` : '') + (cls ? '.' + cls : '')).slice(0, 80);
}
const looksClickable = (el) => Boolean(el.closest(INTERACTIVE)) || getComputedStyle(el).cursor === 'pointer';
async function send(o = {}) {
    if (!allowed())
        return;
    const v = cur;
    if (!v && !o.poll)
        return;
    const b = { sid: sessionId(), pv: v?.pv ?? sessionId(), path: v?.path ?? location.pathname, dev: 'desktop', vw: innerWidth, vh: innerHeight, dh: docH(),
        depth: v?.depth ?? 0, act: v?.act ?? 0, clicks: [] };
    if (o.poll)
        b.poll = true;
    if (o.start) {
        b.start = true;
        if (firstView) {
            firstView = false;
            try {
                if (document.referrer && !document.referrer.startsWith(location.origin))
                    b.ref = new URL(document.referrer).hostname;
            }
            catch { /* no referrer */ }
            const q = new URLSearchParams(location.search);
            b.utm = { source: q.get('utm_source') ?? undefined, medium: q.get('utm_medium') ?? undefined };
        }
    }
    if (o.final)
        b.fin = true;
    if (v && !o.poll && !o.start) {
        b.clicks = v.clicks.splice(0, 40);
        if (rec || v.flagged || watched)
            b.track = v.track.slice(-400);
    }
    if (v && !v.noCopy && (o.snap || o.live)) {
        const html = snapshotHtml();
        if (html) {
            const h = `${html.length}:${html.slice(-200)}`;
            if (!o.live || h !== lastHash) {
                lastHash = h;
                const z = await packHtml(html, MAX_Z_CHARS);
                if (z)
                    b.z = z;
            }
        }
        if (o.snap)
            v.snapped = true;
    }
    if (o.live) {
        b.live = true;
        b.pos = { sx: Math.round(scrollX), sy: Math.round(scrollY), cx: pos.cx, cy: pos.cy, vw: innerWidth, vh: innerHeight, dh: docH() };
    }
    const body = JSON.stringify(b);
    const url = opt?.endpoint ?? '/api/lens';
    try {
        if (o.final) {
            if (!navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' })))
                void fetch(url, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body, credentials: 'same-origin' }).catch(() => undefined);
            return;
        }
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, credentials: 'same-origin' });
        if (r.status !== 200)
            return;
        heard((await r.json()), v);
    }
    catch { /* the next send carries on */ }
}
function heard(j, v) {
    if (j.on === false) {
        on = false;
        stopLive();
        if (pollT)
            clearInterval(pollT);
        return;
    }
    if (typeof j.rec === 'boolean')
        rec = j.rec;
    if (v && j.want)
        v.wantSnap = true;
    if (j.watch && !watched)
        startLive();
    else if (!j.watch && watched)
        stopLive();
    if (v && v === cur && !v.snapped && (rec || v.wantSnap) && Date.now() - v.t0 >= SETTLE_MS)
        void send({ snap: true });
}
function startLive() {
    watched = true;
    // a new watcher has no picture yet: the first frame always carries one, even when the page has not changed since the last copy
    lastHash = '';
    void send({ live: true });
    liveT = setInterval(() => { if (document.visibilityState === 'visible')
        void send({ live: true }); }, LIVE_MS);
}
function stopLive() { watched = false; if (liveT) {
    clearInterval(liveT);
    liveT = undefined;
} }
function begin(viaBack = false) {
    if (!allowed())
        return;
    const path = location.pathname;
    if (cur && cur.path === path)
        return;
    if (cur)
        endView(false);
    if (lensSkip(path, opt?.skip)) {
        cur = null;
        wasPrivate = storedPath(path) !== path;
        return;
    }
    // Back changes the address before the page is drawn again: the private page may still be on screen, so this view takes no copy
    const noCopy = viaBack && wasPrivate;
    wasPrivate = false;
    cur = { pv: crypto.randomUUID(), path, t0: Date.now(), clicks: [], track: [], depth: depthNow(), act: 0, seen: Date.now(), flagged: false, snapped: noCopy, wantSnap: false, noCopy };
    lastHash = '';
    void send({ start: true });
    setTimeout(() => { const v = cur; if (v && !v.snapped && (rec || v.wantSnap))
        void send({ snap: true }); }, SETTLE_MS + 400);
}
function endView(closing) {
    const v = cur;
    if (!v)
        return;
    if (document.visibilityState === 'visible')
        v.act += Date.now() - v.seen;
    v.depth = Math.max(v.depth, depthNow());
    if (flushT) {
        clearTimeout(flushT);
        flushT = undefined;
    }
    void send({ final: true });
    if (!closing)
        cur = null;
}
/** Consent taken back: the view in hand, its clicks and its track are dropped, nothing more is sent, a live view stops. */
function withdraw() {
    cur = null;
    stopLive();
    if (flushT) {
        clearTimeout(flushT);
        flushT = undefined;
    }
}
function later() { if (!flushT)
    flushT = setTimeout(() => { flushT = undefined; void send(); }, FLUSH_MS); }
function onClick(e) {
    const v = cur, t = e.target;
    if (!v || !t || !t.closest || !allowed())
        return;
    const t0 = Date.now() - v.t0;
    const x = Math.round((e.pageX / docW()) * 1000), y = Math.round(e.pageY);
    const sel = selOf(t);
    v.track.push([t0, 2, Math.round(e.clientX), Math.round(e.clientY)]);
    v.clicks.push({ k: 'c', x, y, sel, t: t0 });
    if (rage.hit(e.pageX, e.pageY, Date.now())) {
        const last = v.clicks[v.clicks.length - 1];
        if (last.k === 'c' && v.clicks.filter((c) => c.k === 'r').length < 6) {
            last.k = 'r';
            v.flagged = true;
            if (!v.snapped)
                void send({ snap: true });
        }
    }
    const a = t.closest('a[href]');
    const plainLink = a && !/^#?$|^javascript:/i.test(a.getAttribute('href') ?? '');
    if (!plainLink && !t.closest('input,select,textarea,label,summary') && looksClickable(t)) {
        const mark = responded, path = location.pathname, before = Date.now();
        setTimeout(() => {
            if (!cur || cur !== v || responded !== mark || location.pathname !== path || String(getSelection() ?? ''))
                return;
            if (document.visibilityState !== 'visible' || Date.now() - before < DEAD_MS - 50)
                return;
            v.clicks.push({ k: 'd', x, y, sel, t: t0 });
            v.flagged = true;
            if (!v.snapped)
                void send({ snap: true });
            later();
        }, DEAD_MS);
    }
    later();
}
/** Starts the recorder once. Safe to call on every render of the layout. */
export function startLens(o) {
    if (opt || typeof window === 'undefined')
        return;
    opt = o;
    const go = (viaBack = false) => { if (allowed())
        begin(viaBack); };
    // anything the page does in answer to a click counts as an answer (a dead click is a click that gets none)
    new MutationObserver(() => { responded++; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    addEventListener('focusin', () => { responded++; }, true);
    document.addEventListener('click', onClick, true);
    addEventListener('pointermove', (e) => {
        pos = { cx: Math.round(e.clientX), cy: Math.round(e.clientY) };
        const now = Date.now();
        if (!cur || now - lastMove < 250 || !allowed())
            return;
        lastMove = now;
        cur.track.push([now - cur.t0, 0, pos.cx, pos.cy]);
        if (cur.track.length > 600)
            cur.track.splice(0, 200);
    }, { passive: true });
    addEventListener('scroll', () => {
        responded++;
        const now = Date.now();
        if (!cur || now - lastScroll < 150 || !allowed())
            return;
        lastScroll = now;
        cur.depth = Math.max(cur.depth, depthNow());
        cur.track.push([now - cur.t0, 1, Math.round(scrollY), 0]);
    }, { passive: true });
    for (const k of ['pushState', 'replaceState']) {
        const orig = history[k].bind(history);
        history[k] = (...a) => { const r = orig(...a); queueMicrotask(() => go()); return r; };
    }
    addEventListener('popstate', () => queueMicrotask(() => go(true)));
    addEventListener('pagehide', () => endView(true));
    document.addEventListener('visibilitychange', () => {
        if (cur) {
            if (document.visibilityState === 'hidden')
                cur.act += Date.now() - cur.seen;
            else
                cur.seen = Date.now();
        }
    });
    // the visitor accepts analytics after the page opened, or takes the yes back: then the view in hand is dropped unsent
    addEventListener('almash:consent', () => (allowed() ? begin() : withdraw()));
    const due = poller(POLL_MS);
    pollT = setInterval(() => { if (cur && due())
        void send({ poll: true }); }, 1000);
    go();
}
