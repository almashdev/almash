// The micro-interaction runtime (release 48 AN, one copy for every brand, REQ-078): one listener set for the whole app, no library. Portable: DOM only, no
// framework or brand import; hooks are data attributes and roles, plus the selector lists a build passes in.
//   - motionAllowed(): the system setting and the page's pause control (html[data-motion="reduced"], WCAG 2.2.2);
//   - tabs: a pill that slides to the current tab ([role=tablist] and the build's tab bars);
//   - success ticks: a status that says "Saved" gets a tick (role=status, aria-live, the build's list);
//   - count-up: dashboard figures count up once when they come into view;
//   - stagger: list items added after the first paint rise in, one after another;
//   - a phone number left in a tel field is set out as (416) 555-0100 (data-mo-noformat opts a field out);
//   - a mistyped email says what is wrong under the field;
//   - press highlight: a soft flash from the pointer on buttons marked mo-ripple;
// Nothing on screen at first paint is hidden or moved (no layout shift); everything stops under reduced motion.
import { emailHint } from "../forms/email-hint.js";
const PAUSE_KEY = 'mo-motion';
export const motionAllowed = () => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    && document.documentElement.dataset.motion !== 'reduced';
/** The pause control (WCAG 2.2.2): remembered per browser; returns the new state. */
export function setMotionPaused(paused) {
    const html = document.documentElement;
    if (paused)
        html.dataset.motion = 'reduced';
    else
        delete html.dataset.motion;
    try {
        localStorage.setItem(PAUSE_KEY, paused ? 'reduced' : 'full');
    }
    catch { /* private mode */ }
    return paused;
}
export function motionPaused() { return document.documentElement.dataset.motion === 'reduced'; }
/** An inline script for <head>: the remembered choice before the first paint. */
export const MOTION_PAUSE_SCRIPT = `try{if(localStorage.getItem('${PAUSE_KEY}')==='reduced')document.documentElement.dataset.motion='reduced'}catch(e){}`;
// ---------------------------------------------------------------- tabs
const CURRENT = ':scope > :is([aria-current="page"],[aria-current="true"],[aria-selected="true"],[aria-pressed="true"],.is-on,.is-active)';
function placeTabs(bar, target) {
    const cur = target ?? bar.querySelector(CURRENT);
    if (bar.dataset.moTabs === 'none')
        return;
    let ind = bar.querySelector(':scope > .mo-tab-ind');
    if (!cur) {
        ind?.remove();
        return;
    }
    if (!ind) {
        ind = document.createElement('span');
        ind.className = 'mo-tab-ind';
        ind.setAttribute('aria-hidden', 'true');
        // the current tab's own fill and corners, handed to the marker
        const { backgroundColor: fill, borderRadius } = getComputedStyle(cur);
        ind.style.borderRadius = borderRadius;
        bar.style.setProperty('--mo-tab-fill', fill && fill !== 'rgba(0, 0, 0, 0)' ? fill : 'currentColor');
        if (fill === 'rgba(0, 0, 0, 0)') {
            bar.dataset.moTabs = 'none';
            return;
        } // no filled current tab: left as it is
        bar.prepend(ind);
        bar.dataset.moTabs = 'on';
    }
    const b = bar.getBoundingClientRect(), r = cur.getBoundingClientRect();
    const x = r.left - b.left + bar.scrollLeft, y = r.top - b.top, w = r.width;
    const prevW = Number(ind.dataset.w || 0);
    if (!prevW || !motionAllowed()) {
        ind.style.transition = 'none';
        Object.assign(ind.style, { width: `${w}px`, height: `${r.height}px`, transform: `translate(${x}px, ${y}px)` });
        ind.dataset.w = String(w);
        void ind.offsetWidth;
        ind.style.transition = '';
        return;
    }
    // slide: move and stretch with transform only; the width settles at the end without a transition
    ind.style.height = `${r.height}px`;
    ind.style.transform = `translate(${x}px, ${y}px) scaleX(${w / prevW})`;
    const done = () => { ind.style.transition = 'none'; ind.style.width = `${w}px`; ind.style.transform = `translate(${x}px, ${y}px)`; ind.dataset.w = String(w); void ind.offsetWidth; ind.style.transition = ''; };
    ind.addEventListener('transitionend', done, { once: true });
    window.setTimeout(done, 400);
}
// ---------------------------------------------------------------- count-up
function countUp(el) {
    if (el.dataset.moCounted)
        return;
    el.dataset.moCounted = '1';
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.nodeValue ?? ''));
    if (!node || el.children.length)
        return;
    const text = node.nodeValue ?? '';
    const m = /-?[\d,]*\.?\d+/.exec(text);
    if (!m)
        return;
    const target = Number(m[0].replace(/,/g, ''));
    if (!Number.isFinite(target) || target === 0)
        return;
    const dec = (m[0].split('.')[1] ?? '').length, comma = m[0].includes(',');
    const fmt = (v) => { const s = v.toFixed(dec); return comma ? Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s; };
    const t0 = performance.now(), ms = 700;
    el.style.fontVariantNumeric = 'tabular-nums';
    const tick = (t) => {
        if (node.nodeValue !== text && !node.nodeValue?.startsWith(text.slice(0, m.index)))
            return; // the app changed it
        const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
        node.nodeValue = text.slice(0, m.index) + fmt(target * e) + text.slice(m.index + m[0].length);
        if (p < 1)
            requestAnimationFrame(tick);
        else
            node.nodeValue = text;
    };
    requestAnimationFrame(tick);
}
/** Starts the runtime; returns a function that stops it. */
export function startMotion(hooks = {}) {
    const off = [];
    const tabSel = ['[role="tablist"]', '[data-mo-tablist]', hooks.tabs].filter(Boolean).join(',');
    const countSel = ['[data-count-up]', hooks.counters].filter(Boolean).join(',');
    const listSel = ['[data-mo-list]', hooks.lists].filter(Boolean).join(',');
    const statusSel = ['[role="status"]', '[aria-live="polite"]', hooks.statuses].filter(Boolean).join(',');
    // the remembered pause choice
    try {
        if (localStorage.getItem(PAUSE_KEY) === 'reduced')
            document.documentElement.dataset.motion = 'reduced';
    }
    catch { /* private mode */ }
    // tabs: placed now, on resize, and slid on a click before the next page or panel shows
    // placed again when a tab changes size: the site's letters arrive after the first paint, and the marker stood beside its tab (REQ-149)
    const sized = new WeakSet();
    const ro = 'ResizeObserver' in window ? new ResizeObserver((es) => new Set(es.map((e) => e.target.parentElement)).forEach((b) => { if (b?.matches(tabSel))
        placeTabs(b); })) : null;
    off.push(() => ro?.disconnect());
    const scanTabs = () => document.querySelectorAll(tabSel).forEach((b) => {
        placeTabs(b);
        for (const c of b.children)
            if (ro && !sized.has(c) && !c.classList.contains('mo-tab-ind')) {
                sized.add(c);
                ro.observe(c);
            }
    });
    const onTabClick = (e) => {
        const t = e.target?.closest('a, button, [role="tab"]');
        const bar = t?.parentElement;
        if (!t || !bar || !bar.matches(tabSel) || bar.dataset.moTabs !== 'on')
            return;
        // the clicked tab looks current at once (the app sets it again when its page or panel shows)
        const old = bar.querySelector(':scope > [aria-current]');
        if (old && old !== t && t.tagName === 'A') {
            const v = old.getAttribute('aria-current');
            old.removeAttribute('aria-current');
            t.setAttribute('aria-current', v);
        }
        placeTabs(bar, t);
    };
    document.addEventListener('click', onTabClick, true);
    off.push(() => document.removeEventListener('click', onTabClick, true));
    const onResize = () => scanTabs();
    window.addEventListener('resize', onResize, { passive: true });
    off.push(() => window.removeEventListener('resize', onResize));
    // counters: once, when in view
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting)
            return;
        io.unobserve(e.target);
        const el = e.target;
        if (motionAllowed())
            countUp(el);
    }), { threshold: 0.6 }) : null;
    off.push(() => io?.disconnect());
    const watchCounters = (root) => { if (io && countSel)
        root.querySelectorAll(countSel).forEach((el) => { if (!el.dataset.moCounted && !el.hasAttribute('data-count'))
            io.observe(el); }); };
    // success ticks: a status that now says "Saved"
    const markSaved = (el) => {
        if (el.children.length)
            return; // a plain-text status only (never a toast stack)
        if (/^\s*saved\b/i.test(el.textContent ?? '') && !el.querySelector('[data-mo-saved]'))
            el.setAttribute('data-mo-saved', '');
        else if (!/^\s*saved\b/i.test(el.textContent ?? ''))
            el.removeAttribute('data-mo-saved');
    };
    // a line drawing that has played: not again this session (a client navigation back mounts it again)
    const onDrawn = (e) => { if (e.target?.classList?.contains('mo-draw__fill'))
        document.documentElement.dataset.moDraw = 'done'; };
    document.addEventListener('animationend', onDrawn);
    off.push(() => document.removeEventListener('animationend', onDrawn));
    // the press highlight
    const onDown = (e) => {
        const b = e.target?.closest('.mo-ripple');
        if (!b || !motionAllowed())
            return;
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mo-x', `${e.clientX - r.left}px`);
        b.style.setProperty('--mo-y', `${e.clientY - r.top}px`);
        b.classList.remove('is-mo-pressed');
        void b.offsetWidth;
        b.classList.add('is-mo-pressed');
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    off.push(() => document.removeEventListener('pointerdown', onDown));
    // a phone number left in any shape is set out as (416) 555-0100; anything else stays as typed
    const onPhone = (e) => {
        const f = e.target;
        if (!(f instanceof HTMLInputElement) || f.type !== 'tel' || f.readOnly || f.disabled || f.hasAttribute('data-mo-noformat'))
            return;
        const d = f.value.replace(/\D/g, '');
        const n = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
        if (n.length !== 10 || /[^\d\s()+.-]/.test(f.value) || /^\s*\+(?!1)/.test(f.value))
            return; // another country's number stays
        const out = `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`;
        if (out === f.value)
            return;
        // the native setter plus an input event keeps a controlled field's state
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(f, out);
        f.dispatchEvent(new Event('input', { bubbles: true }));
    };
    document.addEventListener('focusout', onPhone);
    off.push(() => document.removeEventListener('focusout', onPhone));
    const listen = (t, type, fn) => { t.addEventListener(type, fn); off.push(() => t.removeEventListener(type, fn)); };
    // ---------------------------------------------------------------- inline validation: a mistyped email says what is wrong
    // Shown a moment after the field is left, so a press on the button below lands before anything moves.
    const clearHint = (f) => { f.removeAttribute('data-mo-invalid'); hints.get(f)?.remove(); hints.delete(f); };
    const hints = new WeakMap();
    listen(document, 'focusout', (e) => {
        const f = e.target;
        if (!(f instanceof HTMLInputElement) || f.type !== 'email' || f.multiple || f.readOnly || f.disabled)
            return;
        window.setTimeout(() => {
            clearHint(f);
            const why = emailHint(f.value);
            if (!why || !f.isConnected || document.activeElement === f || f.getAttribute('aria-invalid') === 'true')
                return;
            const el = document.createElement('span');
            el.className = 'mo-hint';
            el.setAttribute('role', 'status');
            el.textContent = why;
            const box = f.closest('.field');
            const row = f.parentElement && getComputedStyle(f.parentElement).display.includes('flex') && getComputedStyle(f.parentElement).flexDirection === 'row';
            if (box)
                box.appendChild(el);
            else
                (row ? f.parentElement : f).insertAdjacentElement('afterend', el);
            hints.set(f, el);
            f.setAttribute('data-mo-invalid', '');
            f.removeAttribute('data-mo-valid');
        }, 250);
    });
    listen(document, 'input', (e) => { const f = e.target; if (f instanceof HTMLInputElement && f.hasAttribute('data-mo-invalid'))
        clearHint(f); });
    // what the app adds later: statuses, list items, counters, tab bars
    let queued = false;
    const pending = new Set();
    const flush = () => {
        queued = false;
        const items = [...pending];
        pending.clear();
        let i = 0, tabs = false;
        for (const n of items) {
            if (!n.isConnected)
                continue;
            const st = n.closest(statusSel);
            if (st)
                markSaved(st);
            if (listSel && n.parentElement?.matches(listSel) && motionAllowed() && n instanceof HTMLElement) {
                n.style.setProperty('--mo-i', String(Math.min(i++, 8)));
                n.classList.add('mo-stagger-in');
            }
            watchCounters(n);
            if (!tabs && (n.matches(tabSel) || !!n.closest(tabSel) || !!n.querySelector(tabSel)))
                tabs = true;
        }
        if (tabs)
            scanTabs();
    };
    const mo = new MutationObserver((ms) => {
        for (const m of ms) {
            if (m.type === 'characterData') {
                const p = m.target.parentElement;
                if (p)
                    pending.add(p);
                continue;
            }
            m.addedNodes.forEach((n) => { if (n.nodeType === 1)
                pending.add(n);
            else if (n.parentElement)
                pending.add(n.parentElement); });
        }
        if (!queued && pending.size) {
            queued = true;
            requestAnimationFrame(flush);
        }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    off.push(() => mo.disconnect());
    // the first scan, when the browser is idle (off the hydration's main-thread work)
    const first = () => { scanTabs(); watchCounters(document); };
    const ric = window.requestIdleCallback;
    if (ric)
        ric(first, { timeout: 1200 });
    else
        window.setTimeout(first, 200);
    return () => off.forEach((f) => f());
}
