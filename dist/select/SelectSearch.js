'use client';
import { useEffect } from 'react';
import { match, stand, step } from "./match.js";
const WORDS = { search: 'Search', none: 'Nothing fits. Try another word.', choose: 'Choose', close: 'Close', more: (n) => `${n} more. Type to find one.` };
/** Up to this many choices are all in view, so the search box waits until a letter is typed. */
export const FEW = 5;
/** More rows than this are not drawn at once. */
const ROWS = 200;
const listed = (t) => {
    const s = t instanceof Element ? t.closest('select') : null;
    return s && !s.multiple && s.size <= 1 && !s.disabled && !s.matches(':disabled') && !s.hasAttribute('data-plain') ? s : null;
};
function nameOf(s) {
    const own = s.getAttribute('aria-label') ?? (s.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => (id && document.getElementById(id)?.textContent) || '').join(' ').trim();
    if (own)
        return own;
    const l = s.labels?.[0]?.cloneNode(true);
    l?.querySelectorAll('select, .hint, .error').forEach((x) => x.remove());
    return (l?.textContent ?? '').replace(/\s+/g, ' ').trim() || s.title;
}
/** The colours of the field itself, or of what it stands on: right on a light page, a dark page and a white-label page. */
function colours(s) {
    const fg = getComputedStyle(s).color;
    for (let e = s; e; e = e.parentElement) {
        const bg = getComputedStyle(e).backgroundColor, a = /(?:^rgba\(.*,|\/)\s*([\d.]+)\)$/.exec(bg)?.[1]; // rgba(0, 0, 0, .5) and oklab(1 0 0 / .05)
        if (bg !== 'transparent' && (a === undefined || Number(a) > 0.95))
            return { bg, fg };
    }
    return { bg: light(fg) ? '#16181d' : '#fff', fg }; // a page drawn by a picture or a gradient: what its words can be read on
}
/** Is this colour, in any notation, a light one? */
function light(css) {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    if (!c)
        return false;
    c.fillStyle = css;
    c.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = c.getImageData(0, 0, 1, 1).data;
    return r * 0.299 + g * 0.587 + b * 0.114 > 150;
}
const choices = (s) => [...s.options].map((o, at) => ({ at, label: o.label || o.text, words: o.dataset.words, off: o.disabled || (o.parentElement instanceof HTMLOptGroupElement && o.parentElement.disabled),
    group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : '' })).filter((c) => !s.options[c.at].hidden);
let made = 0;
/** Installs the lists on the page; returns the clean-up. */
export function installSelectSearch(w = WORDS) {
    let close = null, owner = null;
    const open = (s, how) => {
        close?.();
        let all = choices(s), shown = [], drawn = [], on = -1;
        const id = `ss-${++made}`, name = nameOf(s), el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
        const sheet = () => window.innerWidth <= 640 || window.matchMedia('(pointer: coarse) and (max-height: 500px)').matches; // a phone, also on its side
        const box = el('div', 'ss'), head = el('div', 'ss__head'), title = el('p', 'ss__name'), input = el('input', 'ss__find'), list = el('ul', 'ss__list'), note = el('p', 'ss__note'), shut = el('button', 'ss__shut');
        const tone = colours(s), type = getComputedStyle(s);
        box.style.setProperty('--ss-bg', tone.bg);
        box.style.setProperty('--ss-fg', tone.fg);
        box.style.fontFamily = type.fontFamily;
        title.textContent = name || w.choose;
        title.id = `${id}-name`;
        Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: w.search, value: how.typed ?? '', enterKeyHint: 'done' });
        input.setAttribute('autocapitalize', 'none');
        input.setAttribute('autocorrect', 'off');
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-expanded', 'true');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-controls', `${id}-list`);
        input.setAttribute('aria-label', name ? `${w.search}: ${name}` : w.search);
        list.id = `${id}-list`;
        list.tabIndex = -1;
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-labelledby', title.id);
        note.setAttribute('role', 'status');
        shut.type = 'button';
        shut.textContent = w.close;
        shut.addEventListener('click', () => close?.());
        head.append(title, shut, input);
        box.append(head, note, list);
        const mark = (i, see = true) => {
            on = i;
            let cur = null;
            for (const li of list.querySelectorAll('[role=option]')) {
                const is = Number(li.dataset.i) === i;
                li.toggleAttribute('data-on', is);
                if (is)
                    cur = li;
            }
            for (const e of [input, list]) {
                if (cur)
                    e.setAttribute('aria-activedescendant', cur.id);
                else
                    e.removeAttribute('aria-activedescendant');
            }
            if (see)
                cur?.scrollIntoView({ block: 'nearest' });
        };
        const draw = () => {
            const searching = !!input.value.trim();
            shown = match(all, input.value);
            input.hidden = all.length <= FEW && !input.value && document.activeElement !== input;
            list.replaceChildren();
            const now = s.selectedIndex, first = searching ? 0 : Math.max(0, shown.findIndex((c) => c.at === now));
            const rows = Math.max(ROWS, searching ? 0 : first + 20);
            let group = '';
            drawn = shown.slice(0, rows);
            drawn.forEach((c, i) => {
                if (c.group !== group && !searching) {
                    group = c.group;
                    if (group) {
                        const g = el('li', 'ss__group');
                        g.setAttribute('role', 'presentation');
                        g.textContent = group;
                        list.append(g);
                    }
                }
                const li = el('li', 'ss__one');
                li.id = `${id}-${c.at}`;
                li.dataset.i = String(i);
                li.setAttribute('role', 'option');
                li.setAttribute('aria-selected', String(c.at === now));
                if (c.off)
                    li.setAttribute('aria-disabled', 'true');
                li.textContent = c.label.trim() || w.choose;
                if (searching && c.group) {
                    const g = el('span', 'ss__of');
                    g.textContent = c.group;
                    li.append(' ', g);
                }
                list.append(li);
            });
            note.textContent = !shown.length ? w.none : shown.length > rows ? w.more(shown.length - rows) : '';
            list.hidden = !shown.length;
            mark(shown[first] && !shown[first].off ? first : step(drawn, first, 1));
        };
        const place = () => {
            if (!s.isConnected) {
                close?.(false);
                return;
            }
            const v = window.visualViewport, st = box.style;
            box.toggleAttribute('data-sheet', sheet());
            if (sheet()) {
                const hid = v ? Math.max(0, window.innerHeight - v.height - v.offsetTop) : 0;
                st.left = st.right = '0';
                st.top = 'auto';
                st.bottom = `${hid}px`;
                st.width = 'auto';
                st.maxHeight = `${Math.round((v?.height ?? window.innerHeight) * (hid > 0 ? 0.96 : 0.72))}px`;
                return;
            }
            const r = s.getBoundingClientRect();
            const h = v ? Math.min(window.innerHeight, v.offsetTop + v.height) : window.innerHeight; // what the keyboard of a tablet leaves
            if (r.bottom < 0 || r.top > window.innerHeight || !r.width) {
                close?.(false);
                return;
            }
            const p = stand(r, { w: document.documentElement.clientWidth, h }, { h: 380 });
            st.left = `${p.left}px`;
            st.right = 'auto';
            st.width = `${p.width}px`;
            st.maxHeight = `${p.maxHeight}px`;
            st.top = p.top === null ? 'auto' : `${p.top}px`;
            st.bottom = p.bottom === null ? 'auto' : `${p.bottom + window.innerHeight - h}px`;
        };
        const pick = (i) => {
            const c = shown[i];
            if (!c || c.off)
                return;
            close?.();
            if (!s.isConnected || s.matches(':disabled') || s.selectedIndex === c.at)
                return;
            // the browser's own setter, then the two events a list sends: React and plain listeners hear it as if it were picked in the browser's list
            Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex').set.call(s, c.at);
            s.dispatchEvent(new Event('input', { bubbles: true }));
            s.dispatchEvent(new Event('change', { bubbles: true }));
        };
        input.addEventListener('input', draw);
        box.addEventListener('keydown', (e) => {
            const k = e.key;
            // letters go to the search box, wherever the focus is; a page's own shortcuts hear nothing while the list is open
            e.stopPropagation();
            if (e.isComposing)
                return;
            if (e.target === shut && (k === 'Enter' || k === ' '))
                return;
            if (k === 'Escape') {
                e.preventDefault();
                close?.();
            }
            else if (k === 'Tab') {
                e.preventDefault();
                close?.();
            }
            else if (k === 'Enter' || (k === ' ' && e.target !== input)) {
                e.preventDefault();
                pick(on);
            }
            else if (k === 'ArrowDown' || k === 'ArrowUp') {
                e.preventDefault();
                mark(step(drawn, on, k === 'ArrowDown' ? 1 : -1));
            }
            else if (k === 'PageDown' || k === 'PageUp') {
                e.preventDefault();
                mark(step(drawn, on, k === 'PageDown' ? 8 : -8));
            }
            else if (e.target !== input && (k === 'Home' || k === 'End')) {
                e.preventDefault();
                mark(step(drawn, on, k === 'Home' ? -drawn.length : drawn.length));
            }
            else if (e.target !== input && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                input.hidden = false;
                input.focus();
                input.value += k;
                draw();
            }
        });
        const row = (e) => e.target.closest('[role=option]');
        list.addEventListener('pointermove', (e) => { const li = row(e); if (li && e.pointerType === 'mouse' && !li.hasAttribute('aria-disabled') && Number(li.dataset.i) !== on)
            mark(Number(li.dataset.i), false); });
        list.addEventListener('click', (e) => { const li = row(e); if (li)
            pick(Number(li.dataset.i)); });
        // the page under it must not take a press here for one outside its own menu or window
        for (const t of ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'focusin'])
            box.addEventListener(t, (e) => e.stopPropagation());
        box.addEventListener('mousedown', (e) => { if (e.target !== input)
            e.preventDefault(); }); // the focus stays where it is
        const outside = (e) => { if (!(e.target instanceof Node) || box.contains(e.target) || e.target === shade)
            return; const same = listed(e.target) === s; if (!same)
            close?.(false); };
        const moved = (e) => { if (!(e.target instanceof Node) || !box.contains(e.target))
            place(); };
        const gone = (e) => { if (e.target instanceof Node && e.target.contains(box))
            close?.(false); }; // the window it stands in was closed
        const watch = new MutationObserver((l) => { if (!s.isConnected || !box.isConnected) {
            close?.(false);
            return;
        } if (l.some((m) => s.contains(m.target))) {
            all = choices(s);
            draw();
        } });
        close = (back = true) => {
            close = null;
            owner = null;
            watch.disconnect();
            document.removeEventListener('pointerdown', outside, true);
            document.removeEventListener('scroll', moved, true);
            document.removeEventListener('close', gone, true);
            window.removeEventListener('resize', place);
            window.visualViewport?.removeEventListener('resize', place);
            window.visualViewport?.removeEventListener('scroll', place);
            const inside = box.contains(document.activeElement);
            box.remove();
            shade.remove();
            if (inside && back && s.isConnected && !how.touch)
                s.focus({ preventScroll: true });
        };
        owner = s;
        // inside the window or menu the field stands in: a page's own window makes everything outside it unreachable
        const home = s.closest('dialog, [popover], [role=dialog], [aria-modal=true], details') ?? document.body;
        const shade = el('div', 'ss-shade');
        // the shade goes on the click, not on the press: gone earlier, the rest of the tap would land on what is under it
        for (const t of ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'touchend'])
            shade.addEventListener(t, (e) => e.stopPropagation());
        shade.addEventListener('click', (e) => { e.stopPropagation(); close?.(); });
        if (sheet())
            home.append(shade);
        home.append(box);
        if ('popover' in HTMLElement.prototype)
            for (const e of [shade, box])
                if (e.isConnected) {
                    e.popover = 'manual';
                    e.showPopover();
                }
        draw();
        place();
        mark(on);
        // a phone's keyboard would cover half of the list: there the search box waits for a tap
        if (how.touch || input.hidden)
            list.focus({ preventScroll: true });
        else
            input.focus({ preventScroll: true });
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('scroll', moved, true);
        document.addEventListener('close', gone, true);
        window.addEventListener('resize', place);
        window.visualViewport?.addEventListener('resize', place);
        window.visualViewport?.addEventListener('scroll', place);
        watch.observe(document.body, { childList: true, subtree: true });
    };
    const toggle = (s, touch) => { if (owner === s)
        close?.();
    else
        open(s, { touch }); };
    // The press only keeps the browser's list shut; the list opens on the click, once the button is up again. Opened earlier, the release would
    // land on the new panel and a window under it would take that for a press beside itself and close.
    const onMouse = (e) => { const s = e.button === 0 ? listed(e.target) : null; if (s) {
        e.preventDefault();
        s.focus({ preventScroll: true });
    } };
    let label = null; // a press on a field's label only puts the focus there, as in the browser's own list
    const onClick = (e) => {
        const s = listed(e.target), of = e.target instanceof Element && !s ? e.target.closest('label')?.control ?? null : null;
        if (of) {
            label = of;
            setTimeout(() => { label = null; });
            return;
        }
        if (!s || s === label)
            return;
        e.preventDefault();
        toggle(s, false);
    };
    let from = null;
    const onStart = (e) => { const s = listed(e.target), t = e.touches[0]; from = s && t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, s } : null; };
    const onEnd = (e) => {
        const was = from, t = e.changedTouches[0];
        from = null;
        if (!was || !t || !e.cancelable || Math.hypot(t.clientX - was.x, t.clientY - was.y) > 10)
            return; // a scroll that began on the field
        e.preventDefault();
        toggle(was.s, true);
    };
    const onKey = (e) => {
        const s = e.target instanceof HTMLSelectElement ? listed(e.target) : null;
        if (!s || e.defaultPrevented || e.ctrlKey || e.metaKey)
            return;
        const letter = e.key.length === 1 && e.key !== ' ' && !e.altKey;
        if (!letter && !['ArrowDown', 'ArrowUp', ' ', 'F4'].includes(e.key))
            return;
        e.preventDefault();
        open(s, { touch: false, typed: letter ? e.key : undefined });
    };
    document.addEventListener('mousedown', onMouse, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('touchstart', onStart, { capture: true, passive: true });
    document.addEventListener('touchend', onEnd, { capture: true, passive: false });
    return () => {
        close?.(false);
        document.removeEventListener('mousedown', onMouse, true);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKey, true);
        document.removeEventListener('touchstart', onStart, true);
        document.removeEventListener('touchend', onEnd, true);
    };
}
/** Mount once in the root layout, with the styles "@almash/kit/select/select.css". Draws nothing by itself. */
export function SelectSearch() {
    useEffect(() => installSelectSearch(), []);
    return null;
}
