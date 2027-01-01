'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// React pieces of the motion kit (release 48 AN). Portable: React only. Styles: the kit's motion.css plus the brand's own tokens (--mo-* variables, see README).
import { useEffect, useSyncExternalStore } from 'react';
import { motionPaused, setMotionPaused, startMotion } from "./runtime.js";
/** Mount once in the root layout. */
export function MotionRuntime({ hooks }) {
    const key = JSON.stringify(hooks ?? {});
    useEffect(() => startMotion(JSON.parse(key)), [key]);
    return null;
}
const PAUSE_EVENT = 'mo-motion-change';
const subscribePause = (cb) => { window.addEventListener(PAUSE_EVENT, cb); return () => window.removeEventListener(PAUSE_EVENT, cb); };
/** The pause control (WCAG 2.2.2 Pause, Stop, Hide): stops every animation on the site, remembered in this browser. */
export function MotionPauseToggle({ className = '', labels = ['Pause animations', 'Play animations'] }) {
    const paused = useSyncExternalStore(subscribePause, motionPaused, () => false);
    return (_jsx("button", { type: "button", className: className, "aria-pressed": paused, onClick: () => { setMotionPaused(!paused); window.dispatchEvent(new Event(PAUSE_EVENT)); }, "data-testid": "motion-pause", children: paused ? labels[1] : labels[0] }));
}
/** A tick that pops and draws itself (after a save); decorative unless a label is given. */
export function SuccessTick({ label, className = '' }) {
    return (_jsxs("svg", { className: `mo-tick ${className}`.trim(), viewBox: "0 0 20 20", role: label ? 'img' : undefined, "aria-label": label, "aria-hidden": label ? undefined : true, children: [_jsx("circle", { cx: "10", cy: "10", r: "10", fill: "currentColor" }), _jsx("path", { d: "M5.5 10.5l3 3 6-7", fill: "none", stroke: "#fff", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round", pathLength: 1 })] }));
}
