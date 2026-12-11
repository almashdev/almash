'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { isMuted, onMute, setMuted } from "./sound.js";
/** The sound switch every game shows: a 44px button, announced as "Sound on/off", kept per browser. Style it with
 *  .fx-mute (motion.css); the brand sets colours through the variables there. */
export function MuteButton({ className = '' }) {
    const [muted, set] = useState(false);
    useEffect(() => { set(isMuted()); return onMute(set); }, []);
    return (_jsx("button", { type: "button", className: `fx-mute ${className}`.trim(), "aria-pressed": !muted, "aria-label": muted ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off', onClick: () => setMuted(!muted), "data-testid": "fx-mute", children: _jsxs("svg", { viewBox: "0 0 24 24", width: "20", height: "20", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [_jsx("path", { d: "M4 9v6h4l5 4V5L8 9H4z" }), muted ? _jsx("path", { d: "M17 9l5 6M22 9l-5 6" }) : _jsx("path", { d: "M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" })] }) }));
}
