'use client';
const SKIP = '[data-bug-report-ui], [data-app-lock]';
function shown(el) {
    if (!(el instanceof HTMLElement) || el.closest(SKIP))
        return false;
    if (!el.getClientRects().length)
        return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) !== 0;
}
function onTop(el) {
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 40), 0), window.innerHeight - 1);
    const hit = document.elementFromPoint(x, y);
    return !!hit && el.contains(hit);
}
function modalDialogs(own) {
    return Array.from(document.querySelectorAll('dialog[open]')).filter((d) => d !== own && !d.closest(SKIP) && (() => { try {
        return d.matches(':modal');
    }
    catch {
        return false;
    } })());
}
/** The pop-up the button must be shown in or above, or null when the header's button can be pressed. */
export function topOverlay(trigger, own) {
    if (typeof document === 'undefined')
        return null;
    // the bug report form itself is open: nothing to add
    if (own?.open)
        return null;
    const modals = modalDialogs(own);
    if (modals.length)
        return { el: modals.find(onTop) ?? modals[modals.length - 1], mode: 'inside' };
    const ariaModal = Array.from(document.querySelectorAll('[aria-modal="true"]')).filter(shown);
    if (ariaModal.length)
        return { el: ariaModal[ariaModal.length - 1], mode: 'above' };
    if (!trigger)
        return null;
    // the header's button made inert by a pop-up, or covered by a drawer or panel
    if (trigger.closest('[inert]')) {
        const any = Array.from(document.querySelectorAll('[role="dialog"], dialog[open]')).filter(shown);
        return any.length ? { el: any[any.length - 1], mode: 'above' } : null;
    }
    const r = trigger.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight)
        return null;
    const covering = Array.from(document.querySelectorAll('[role="dialog"], dialog[open]')).filter(shown);
    if (!covering.length || onTop(trigger))
        return null;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const by = covering.find((c) => hit && c.contains(hit));
    return by ? { el: by, mode: 'above' } : null;
}
/** Where the slim tab of a phone stands, in px from the top: just above the pop-up, else just below it, so it never lies
 *  over the pop-up's title or a field. Undefined (the style sheet's own place) on a wide window or beside a pop-up that
 *  fills the height. */
export function tabTop(pop, w, h) {
    if (w > 768)
        return undefined;
    if (pop.top >= 52)
        return Math.round(pop.top - 48);
    return h - pop.bottom >= 52 ? Math.round(pop.bottom + 4) : undefined;
}
/** topOverlay with the tab's place. */
export function placedOverlay(trigger, own) {
    const o = topOverlay(trigger, own);
    return o && { ...o, top: tabTop(o.el.getBoundingClientRect(), window.innerWidth, window.innerHeight) };
}
function titleOf(el) {
    const by = el.getAttribute('aria-labelledby');
    const t = el.getAttribute('aria-label') || (by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ') : '')
        || el.querySelector('h1, h2, h3, legend')?.textContent || '';
    return t.replace(/\s+/g, ' ').trim().slice(0, 80);
}
/** The pop-ups open when the report was started, for its log: kind, title and test id ("" when none). The server
 *  cleans it again (logs.ts cleanContext) like every other fact the browser sends. */
export function describeOverlays(own) {
    if (typeof document === 'undefined')
        return '';
    const seen = new Set();
    const out = [];
    const add = (el, kind) => {
        if (seen.has(el) || el === own || el.closest(SKIP))
            return;
        seen.add(el);
        const id = el.getAttribute('data-testid');
        out.push(`${kind}: ${titleOf(el) || 'untitled'}${id ? ` [${id}]` : ''}`);
    };
    modalDialogs(own).forEach((d) => add(d, 'modal dialog'));
    document.querySelectorAll('[aria-modal="true"]').forEach((el) => { if (shown(el))
        add(el, 'modal'); });
    document.querySelectorAll('dialog[open], [role="dialog"]').forEach((el) => { if (shown(el))
        add(el, 'panel'); });
    return out.slice(0, 5).join(' | ');
}
