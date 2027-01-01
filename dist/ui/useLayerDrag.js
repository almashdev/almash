'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clampOffset, readOff } from "./layer-drag.js";
/** Makes a fixed layer draggable by a handle. Put `style` on the layer and `handle` on its header; a drag that
 *  starts on a button or link is not a drag. The place is kept in this browser under `key`. */
export function useLayerDrag(key) {
    const el = useRef(null);
    const k = `ak-layer:${key}`;
    // client-only layers (a pop-up that opens after the page loaded): the saved place is read once, at the first render
    const [off, setOff] = useState(() => { try {
        return typeof window === 'undefined' ? { x: 0, y: 0 } : readOff(window.localStorage.getItem(k));
    }
    catch {
        return { x: 0, y: 0 };
    } });
    const start = useRef(null);
    const fit = useCallback((o) => {
        return el.current ? clampOffset(o, el.current.getBoundingClientRect(), window.innerWidth, window.innerHeight) : o;
    }, []);
    // the layer opened: a place saved on a larger screen comes back inside this one
    const ref = useCallback((n) => { el.current = n; if (n)
        setOff((o) => (o.x || o.y ? fit(o) : o)); }, [fit]);
    const keep = (o) => { try {
        if (o.x || o.y)
            window.localStorage.setItem(k, JSON.stringify(o));
        else
            window.localStorage.removeItem(k);
    }
    catch { /* private mode */ } };
    // the screen got smaller: bring the layer back inside it
    useEffect(() => {
        const f = () => setOff((o) => fit(o));
        window.addEventListener('resize', f);
        return () => window.removeEventListener('resize', f);
    }, [fit]);
    const handle = {
        onPointerDown: (e) => {
            if (e.target.closest('button, a, input, textarea, select'))
                return;
            start.current = { px: e.clientX, py: e.clientY, o: off };
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: (e) => {
            const s = start.current;
            if (s)
                setOff(fit({ x: s.o.x + e.clientX - s.px, y: s.o.y + e.clientY - s.py }));
        },
        onPointerUp: () => {
            if (!start.current)
                return;
            start.current = null;
            keep(off);
        },
        onDoubleClick: (e) => {
            if (e.target.closest('button, a, input, textarea, select'))
                return;
            setOff({ x: 0, y: 0 });
            keep({ x: 0, y: 0 });
        },
        // the keyboard's way: arrow keys move it, Home puts it back
        onKeyDown: (e) => {
            if (e.target !== e.currentTarget)
                return;
            const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24], Home: [0, 0] }[e.key];
            if (!d)
                return;
            e.preventDefault();
            const o = e.key === 'Home' ? { x: 0, y: 0 } : fit({ x: off.x + d[0], y: off.y + d[1] });
            setOff(o);
            keep(o);
        },
        tabIndex: 0, role: 'group', 'aria-label': 'Move this window: arrow keys, Home puts it back',
        style: { cursor: 'grab', touchAction: 'none' },
        title: 'Drag to move, double click to put it back'
    };
    const style = off.x || off.y ? { translate: `${off.x}px ${off.y}px` } : {};
    return { ref, style, handle };
}
