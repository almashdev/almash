'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { back as goBack, baseOf, canNext, currentStep, flowsFor, next as goNext, onPage, place, progress, routeMatches, selectorOf, skip as goSkip, startFor, startRun, sync, pageFirst, GUIDE_START_EVENT, DEFAULT_BASES } from "./engine.js";
// Guide me (kit guide-me; reference platform release 50, 3950 and 4100): the coach for any portal. Off by default; the
// Guide me button opens the menu (keep it on, and the workflows this person may run, this page's first), and a page's
// GuideMeLink starts its workflow there. A run is kept on this device (it survives every page and a reload) and, for a
// signed-in person, on the server through `endpoint` (resumed on another device; an Admin sees the completions and the
// drop-off step: sql/guide-me.sql.tmpl). The coach mark never takes the page's clicks: a ring around the element
// (pointer-events none) and a small card beside it, clear of Report a bug. Styles: '@almash/kit/guide-me/guide-me.css'.
// Props: `flows` (the business's step files), `portal`, and who the person is: `admin`, `functions` (staff), `people`
// ('customer', 'owner', ...) and `visitor` (the public site: nothing is kept on the server). `guideHref` maps a guide
// portal to its guide page. `buttonClass` (the menu button) and `quietClass`: the business's own button classes.
const LOCAL = 'almash-guide-me-run';
const OFFERED = 'almash-guide-me-offered';
// never over Report a bug, the field tabs, or a primary button other than the one it points at
const AVOID = '[data-testid="bug-report-open"], [data-bug-report-ui], [data-guide-avoid]';
const NONE = [];
const store = {
    get(k, s) { try {
        const v = (s ?? localStorage).getItem(k);
        return v ? JSON.parse(v) : null;
    }
    catch {
        return null;
    } },
    set(k, v, s) { try {
        if (v === null)
            (s ?? localStorage).removeItem(k);
        else
            (s ?? localStorage).setItem(k, JSON.stringify(v));
    }
    catch { /* storage blocked: the run lasts for this page */ } }
};
// the public site (not signed in) keeps nothing on the server
let anonymous = false;
let endpointUrl = '/api/guide-me';
const post = (body) => anonymous ? Promise.resolve(null) : fetch(endpointUrl, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
const visible = (el) => el instanceof HTMLElement && el.getClientRects().length > 0 && !el.closest('[data-guide-me-ui]');
const find = (t) => {
    try {
        for (const el of document.querySelectorAll(selectorOf(t)))
            if (visible(el))
                return el;
    }
    catch { /* a malformed selector in a step file */ }
    return null;
};
const fieldOf = (el) => (el && el.matches('input, select, textarea') ? el : el?.querySelector('input:not([type="hidden"]), select, textarea'));
/** The page as the engine reads it. */
function domProbe(clicks) {
    return {
        path: window.location.pathname, search: window.location.search,
        exists: (t) => !!find(t),
        value: (t) => { const f = fieldOf(find(t)); return f ? f.value : null; },
        checked: (t) => { const el = find(t); if (!el)
            return false; if (el instanceof HTMLInputElement)
            return el.checked; return !!el.querySelector('input:checked'); },
        attr: (t, n) => { for (const el of document.querySelectorAll(selectorOf(t)))
            if (!el.closest('[data-guide-me-ui]'))
                return el.getAttribute(n); return null; },
        clicked: (t) => clicks.has(t)
    };
}
const noop = () => () => { };
const localRun = (portal, flowById) => {
    const local = typeof window === 'undefined' ? null : store.get(LOCAL);
    const f = local ? flowById(local.flow) : undefined;
    return local && f && local.portal === portal && Array.isArray(local.steps) ? { flow: f, run: local } : null;
};
const sameUi = (a, b) => !!a && a.key === b.key && a.here === b.here && a.nextOk === b.nextOk && JSON.stringify([a.ring, a.card]) === JSON.stringify([b.ring, b.card]);
export function GuideMe({ flows, portal, admin = false, functions = NONE, people = null, visitor = false, bases = DEFAULT_BASES, endpoint = '/api/guide-me', guideHref = {}, buttonClass = 'gm-btn-base', quietClass = 'gm-act', label = 'Guide me' }) {
    const pathname = usePathname();
    const router = useRouter();
    const fnKey = functions.join(' ');
    const anon = visitor && !people && !admin && !functions.length;
    // the module's post() reads these: set before the first fetch below (effects run in order)
    useEffect(() => { anonymous = anon; endpointUrl = endpoint; }, [anon, endpoint]);
    const flowById = useCallback((id) => flows.find((f) => f.id === id), [flows]);
    const fallback = bases[bases.length - 1] ?? '/staff';
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the functions by value
    const mine = useMemo(() => flowsFor(flows, { admin, functions, people, visitor }), [flows, admin, fnKey, people, visitor]);
    const [on, setOn] = useState(false);
    const [menu, setMenu] = useState(false);
    // the run kept on this device (it survives every page and a reload); shown once the page is in the browser
    const [view, setView] = useState(() => localRun(portal, flowById));
    const [done, setDone] = useState(null);
    const [offered, setOffered] = useState(() => (typeof window === 'undefined' ? [] : store.get(OFFERED, sessionStorage) ?? []));
    const mounted = useSyncExternalStore(noop, () => true, () => false);
    const [ui, setUi] = useState(null);
    const clicks = useRef(new Set());
    const card = useRef(null);
    const btn = useRef(null);
    const menuRef = useRef(null);
    const viewRef = useRef(null);
    useEffect(() => { viewRef.current = view; });
    const save = useCallback((v) => { store.set(LOCAL, v ? v.run : null); viewRef.current = v; setView(v); }, []);
    // the preference, and the run on the server when this device has none (resumed on another device)
    useEffect(() => {
        const local = localRun(portal, flowById);
        let live = true;
        if (anon)
            return;
        void fetch(endpoint, { cache: 'no-store' }).then((r) => { if (r.status === 401)
            anonymous = true; return r.ok ? r.json() : null; }).then((j) => {
            if (!live || !j)
                return;
            setOn(!!j.on);
            const r = j.run;
            if (!local && r && r.portal === portal) {
                const f = flowById(r.flow);
                const b = baseOf(window.location.pathname, bases) ?? fallback;
                if (f) {
                    const run = startRun(f, portal, b, Date.parse(r.started_at) || Date.now());
                    setView({ flow: f, run: { ...run, id: r.id, index: Math.min(r.index, run.steps.length - 1), skipped: r.skipped ?? [] } });
                }
            }
        }).catch(() => undefined);
        return () => { live = false; };
    }, [portal, endpoint, flowById, bases, fallback, anon]);
    const start = useCallback((id) => {
        const f = flowById(id);
        if (!f || !mine.includes(f))
            return;
        const b = baseOf(window.location.pathname, bases) ?? fallback;
        clicks.current.clear();
        const r0 = startRun(f, portal, b, Date.now());
        const o = sync(f, r0, domProbe(clicks.current));
        const run = o.run;
        setMenu(false);
        setDone(null);
        save({ flow: f, run });
        void post({ op: 'start', flow: f.id, portal, total: run.steps.length, step: run.steps[run.index] ?? null }).then((x) => {
            const v = viewRef.current;
            if (x?.id && v && v.run.startedAt === run.startedAt)
                save({ flow: v.flow, run: { ...v.run, id: x.id } });
        });
        const s = currentStep(f, run);
        const here = startFor(f, portal, b);
        if (s && !onPage(s, domProbe(clicks.current), b) && !routeMatches(here.split('?')[0], window.location.pathname, '', b))
            router.push(here);
    }, [mine, portal, router, save, flowById, bases, fallback]);
    const finish = useCallback((status) => {
        const v = viewRef.current;
        if (!v)
            return;
        void post({ op: 'end', run: v.run.id, status, index: v.run.index, step: v.run.steps[v.run.index] ?? null, skipped: v.run.skipped });
        if (status === 'completed')
            setDone(v.flow.title);
        save(null);
    }, [save]);
    // a page's "Guide me through this" link
    useEffect(() => {
        const go = (e) => { const id = e.detail?.flow; if (id)
            start(id); };
        window.addEventListener(GUIDE_START_EVENT, go);
        return () => window.removeEventListener(GUIDE_START_EVENT, go);
    }, [start]);
    // kept on: on the first page of a workflow, a quiet offer (once a session for each workflow)
    const offer = useMemo(() => {
        if (!on || view || !mounted || !pathname)
            return null;
        const b = baseOf(pathname, bases) ?? fallback;
        return mine.find((x) => !offered.includes(x.id) && routeMatches(startFor(x, portal, b), pathname, '', b)) ?? null;
    }, [on, view, mounted, pathname, mine, portal, offered, bases, fallback]);
    // every change of the page: the engine looks again
    const look = useCallback(() => {
        const v = viewRef.current;
        if (!v) {
            setUi(null);
            return;
        }
        const pr = domProbe(clicks.current);
        const o = sync(v.flow, v.run, pr);
        if (o.kind === 'completed') {
            finish('completed');
            return;
        }
        if (o.run.index !== v.run.index) {
            clicks.current.clear();
            save({ flow: v.flow, run: o.run });
            void post({ op: 'step', run: o.run.id, index: o.run.index, step: o.run.steps[o.run.index] ?? null, skipped: o.run.skipped });
        }
        else if (o.run !== v.run)
            save({ flow: v.flow, run: o.run });
        // what the card shows, and where the ring and the card go
        const s = currentStep(v.flow, o.run);
        if (!s)
            return;
        const here = onPage(s, pr, o.run.base);
        const el = here && s.target ? find(s.target) : null;
        const vw = document.documentElement.clientWidth;
        const vh = window.innerHeight;
        const rb = el?.getBoundingClientRect();
        const ring = rb ? { x: rb.left - 4, y: rb.top - 4, w: rb.width + 8, h: rb.height + 8 } : null;
        const avoid = [...document.querySelectorAll(AVOID)].filter((e) => visible(e) && !(el && (e === el || e.contains(el) || el.contains(e))) && e.getBoundingClientRect().bottom > 0 && e.getBoundingClientRect().top < vh).slice(0, 24).map((e) => { const r = e.getBoundingClientRect(); return { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }; });
        const ch = card.current?.getBoundingClientRect().height || 170;
        const next = { key: `${v.flow.id}:${o.run.index}`, here, nextOk: canNext(s, pr, o.run.base), ring, card: card.current ? place(ring, { w: Math.min(352, vw - 32), h: ch }, { w: vw, h: vh }, avoid) : null };
        setUi((old) => (sameUi(old, next) ? old : next));
    }, [finish, save]);
    useEffect(() => {
        if (!view)
            return;
        let raf = 0;
        const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(look); };
        const clicked = (e) => {
            const v = viewRef.current;
            const s = v && currentStep(v.flow, v.run);
            if (s?.target && e.target instanceof Element && e.target.closest(selectorOf(s.target)) && !e.target.closest('[data-guide-me-ui]'))
                clicks.current.add(s.target);
            soon();
        };
        const mo = new MutationObserver(soon);
        mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ok', 'data-missing', 'data-pending', 'data-sent', 'data-kind', 'open', 'class', 'value'] });
        document.addEventListener('input', soon, true);
        document.addEventListener('change', soon, true);
        document.addEventListener('click', clicked, true);
        window.addEventListener('resize', soon);
        window.addEventListener('scroll', soon, true);
        const t = window.setInterval(soon, 800);
        soon();
        return () => {
            mo.disconnect();
            cancelAnimationFrame(raf);
            window.clearInterval(t);
            document.removeEventListener('input', soon, true);
            document.removeEventListener('change', soon, true);
            document.removeEventListener('click', clicked, true);
            window.removeEventListener('resize', soon);
            window.removeEventListener('scroll', soon, true);
        };
    }, [view, look, pathname]);
    const step = view ? currentStep(view.flow, view.run) : null;
    const stepKey = view ? `${view.flow.id}:${view.run.index}` : '';
    const shown = ui && ui.key === stepKey ? ui : null;
    const here = shown ? shown.here : true;
    // a new step: its element into view
    useEffect(() => {
        if (!stepKey)
            return;
        const s = viewRef.current && currentStep(viewRef.current.flow, viewRef.current.run);
        const el = s?.target ? find(s.target) : null;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        if (r.top < 64 || r.bottom > window.innerHeight - 160)
            el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, [stepKey]);
    // the menu: Escape and a click outside close it
    useEffect(() => {
        if (!menu)
            return;
        // whole menu inside the window, wherever the button sits: a side menu on the left put it past the left edge
        const el = menuRef.current, at = btn.current?.getBoundingClientRect();
        if (el && at && getComputedStyle(el).position !== 'fixed') {
            const r = el.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight;
            const inside = (v, size, max) => Math.max(8, Math.min(v, max - size - 8));
            Object.assign(el.style, { position: 'fixed', right: 'auto', left: `${inside(at.right - r.width, r.width, W)}px`, top: `${inside(at.bottom + 8, r.height, H)}px` });
        }
        const k = (e) => { if (e.key === 'Escape') {
            setMenu(false);
            btn.current?.focus();
        } };
        const out = (e) => { if (!menuRef.current?.contains(e.target) && !btn.current?.contains(e.target))
            setMenu(false); };
        document.addEventListener('keydown', k);
        document.addEventListener('pointerdown', out, true);
        return () => { document.removeEventListener('keydown', k); document.removeEventListener('pointerdown', out, true); };
    }, [menu]);
    // the done note goes by itself
    useEffect(() => { if (!done)
        return; const t = window.setTimeout(() => setDone(null), 6000); return () => window.clearTimeout(t); }, [done]);
    const keepOn = (v) => { setOn(v); void post({ op: 'pref', on: v }); };
    const act = (what) => {
        const v = viewRef.current;
        if (!v)
            return;
        const p = domProbe(clicks.current);
        if (what === 'back') {
            clicks.current.clear();
            save({ flow: v.flow, run: goBack(v.flow, v.run, p) });
            return;
        }
        const o = what === 'next' ? goNext(v.flow, v.run, p) : goSkip(v.flow, v.run, p);
        clicks.current.clear();
        if (o.kind === 'completed') {
            save({ flow: v.flow, run: o.run });
            finish('completed');
            return;
        }
        save({ flow: v.flow, run: o.run });
        void post({ op: 'step', run: o.run.id, index: o.run.index, step: o.run.steps[o.run.index] ?? null, skipped: o.run.skipped });
    };
    // a bar that stays at the bottom of a phone (Menu, Inbox) keeps its place: the offer stands above it
    const offerBox = useRef(null);
    useEffect(() => {
        const el = offerBox.current;
        if (!el)
            return;
        const put = () => {
            let bar = 0;
            for (const x of [0.2, 0.5, 0.8])
                for (let e = document.elementsFromPoint(innerWidth * x, innerHeight - 3).find((n) => !n.closest('[data-guide-me-ui]')) ?? null; e; e = e.parentElement) {
                    const r = e.getBoundingClientRect();
                    if (getComputedStyle(e).position === 'fixed' && r.height < 160 && r.width > innerWidth * 0.6)
                        bar = Math.max(bar, innerHeight - r.top);
                }
            el.style.bottom = bar ? `${Math.round(bar) + 8}px` : '';
        };
        put();
        window.addEventListener('resize', put);
        return () => window.removeEventListener('resize', put);
    }, [offer, menu, view]);
    const dismissOffer = (f) => { const n = [...offered, f.id]; store.set(OFFERED, n, sessionStorage); setOffered(n); };
    if (!mine.length)
        return null;
    const groups = menu ? pageFirst(mine, portal, pathname ?? '', typeof window === 'undefined' ? '' : window.location.search, bases) : { here: [], rest: [] };
    const item = (f) => _jsx("li", { children: _jsxs("button", { type: "button", onClick: () => start(f.id), "data-testid": `guide-me-start-${f.id}`, children: [_jsx("b", { children: f.title }), _jsx("span", { children: f.summary })] }) }, f.id);
    const pg = view ? progress(view.run) : null;
    const nextOk = !!shown?.nextOk;
    const pos = shown && shown.card ? { ring: shown.ring, card: shown.card } : null;
    const href = step?.href && view ? step.href.replace('{base}', view.run.base) : null;
    // on another page than the step's: one line that leads back, so the page under it can be read (REQ-112)
    const away = !here && !!href;
    const guide = view?.flow.guide && guideHref[view.flow.guide.portal] ? `${guideHref[view.flow.guide.portal]}#${view.flow.guide.slug}` : null;
    return (_jsxs(_Fragment, { children: [_jsxs("span", { className: "gm-anchor", children: [_jsxs("button", { ref: btn, type: "button", className: `${buttonClass} gm-btn${portal === 'account' ? ' gm-btn--words' : ''}${mounted && (on || view) ? ' is-on' : ''}`, title: label, "aria-haspopup": "true", "aria-expanded": menu, onClick: () => setMenu(!menu), "data-testid": "guide-me-open", "data-guide-me-ui": true, children: [_jsxs("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "8.5" }), _jsx("path", { d: "M15.5 8.5l-2 5-5 2 2-5z" })] }), _jsx("span", { className: "gm-lbl", children: label })] }), menu && _jsxs("div", { ref: menuRef, className: "gm-menu", role: "dialog", "aria-label": "Guide me", "data-testid": "guide-me-menu", "data-guide-me-ui": true, children: [_jsxs("label", { className: "gm-switch", htmlFor: "gm-keep", children: [_jsx("input", { id: "gm-keep", type: "checkbox", role: "switch", checked: on, onChange: (e) => keepOn(e.target.checked), "data-testid": "guide-me-keep" }), _jsxs("span", { children: [_jsx("b", { children: "Keep Guide me on" }), _jsx("span", { className: "gm-muted", children: "On the first page of a workflow, it offers to walk you through it." })] })] }), groups.here.length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { className: "gm-menu__h", children: "On this page" }), _jsx("ul", { className: "gm-flows", "data-testid": "guide-me-here", children: groups.here.map(item) })] }), groups.rest.length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { className: "gm-menu__h", children: groups.here.length ? 'Everything else' : 'Walk me through' }), _jsx("ul", { className: "gm-flows", "data-testid": "guide-me-all", children: groups.rest.map(item) })] }), mounted && view && _jsx("p", { className: "gm-menu__foot", children: _jsx("button", { type: "button", className: quietClass, onClick: () => { setMenu(false); finish('exited'); }, "data-testid": "guide-me-stop", children: "Stop the guide" }) })] })] }), mounted && createPortal(_jsxs(_Fragment, { children: [!menu && view && step && pos?.ring && _jsx("div", { className: "gm-ring", "aria-hidden": "true", style: { transform: `translate(${pos.ring.x}px, ${pos.ring.y}px)`, width: pos.ring.w, height: pos.ring.h }, "data-guide-me-ui": true }), view && step && pg && (_jsxs("div", { ref: card, className: `gm-card gm-card--${pos?.card.side ?? 'float'}${away ? ' gm-card--away' : ''}`, role: "dialog", "aria-modal": "false", "aria-labelledby": "gm-text", "data-guide-me-ui": true, "data-testid": "guide-me-card", "data-step": step.id, style: { transform: pos ? `translate(${pos.card.x}px, ${pos.card.y}px)` : undefined, visibility: pos && !menu ? undefined : 'hidden' }, children: [pos?.card.arrowX != null && _jsx("span", { className: "gm-card__arrow", style: { left: pos.card.arrowX }, "aria-hidden": "true" }), _jsxs("p", { className: "gm-card__top", children: [_jsx("span", { className: "gm-card__flow", children: view.flow.title }), _jsxs("span", { className: "gm-card__n", "data-testid": "guide-me-progress", children: ["Step ", pg.at, " of ", pg.of] })] }), _jsx("div", { className: "gm-card__bar", "aria-hidden": "true", children: _jsx("span", { style: { width: `${Math.round((pg.at / pg.of) * 100)}%` } }) }), _jsx("p", { className: "gm-card__text", id: "gm-text", "aria-live": "polite", "data-testid": "guide-me-text", children: step.text }), away && _jsx("p", { className: "gm-small", children: _jsxs("a", { className: "gm-a", href: href, onClick: (e) => { e.preventDefault(); router.push(href); }, "data-testid": "guide-me-go", children: ["Continue: ", view.flow.title] }) }), nextOk && step.done && !step.read && _jsxs("p", { className: "gm-card__ok gm-small", role: "status", children: [_jsx("span", { "aria-hidden": "true", children: "\u2713" }), " Done"] }), _jsxs("div", { className: "gm-card__acts", children: [_jsx("button", { type: "button", className: "gm-act", onClick: () => act('back'), disabled: view.run.index === 0, title: view.run.index === 0 ? 'This is the first step' : undefined, "data-testid": "guide-me-back", children: "Back" }), _jsx("button", { type: "button", className: "gm-act", onClick: () => act('skip'), "data-testid": "guide-me-skip", children: "Skip" }), _jsx("button", { type: "button", className: "gm-act gm-act--primary", onClick: () => act('next'), disabled: !nextOk, "data-testid": "guide-me-next", title: nextOk ? undefined : 'Do this step on the page: it moves on by itself', children: view.run.index + 1 >= view.run.steps.length ? 'Finish' : 'Next' }), _jsx("button", { type: "button", className: "gm-card__x", onClick: () => finish('exited'), "aria-label": "Exit the guide", "data-testid": "guide-me-exit", children: _jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", children: _jsx("path", { d: "M6 6l12 12M18 6L6 18" }) }) })] }), guide && _jsx("p", { className: "gm-card__more gm-small", children: _jsx("a", { className: "gm-a", href: guide, target: "_blank", rel: "noopener", children: "Read the guide chapter" }) })] }, stepKey)), !menu && !view && offer && (_jsxs("div", { ref: offerBox, className: "gm-card gm-card--offer", role: "dialog", "aria-modal": "false", "aria-label": "Guide me", "data-guide-me-ui": true, "data-testid": "guide-me-offer", children: [_jsx("p", { className: "gm-card__text", children: _jsxs("b", { children: ["Guide me through ", offer.title.charAt(0).toLowerCase() + offer.title.slice(1), "?"] }) }), _jsxs("div", { className: "gm-card__acts", children: [_jsx("button", { type: "button", className: "gm-act gm-act--primary", onClick: () => start(offer.id), "data-testid": "guide-me-offer-start", children: "Start" }), _jsx("button", { type: "button", className: "gm-act", onClick: () => dismissOffer(offer), "data-testid": "guide-me-offer-no", children: "Not now" })] })] })), !menu && done && _jsx("div", { className: "gm-card gm-card--offer gm-card--done", role: "status", "data-guide-me-ui": true, "data-testid": "guide-me-done", children: _jsxs("p", { className: "gm-card__text", children: [_jsx("span", { "aria-hidden": "true", children: "\u2713" }), " ", done, ": all done."] }) })] }), document.body)] }));
}
