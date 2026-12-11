'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { haptic, share } from "./bridge.js";
// Share a page through the phone's share sheet, in the store app only (app-only: hidden in browsers, where the
// browser's own share is one tap away). One copy for every brand (REQ-078); the brand passes its words and its class.
export function ShareButton({ title, path, text, className }) {
    return (_jsxs("button", { type: "button", className: `${className} app-only`, "data-testid": "app-share", onClick: async () => { if (await share({ title, text, url: new URL(path, location.origin).toString() }))
            haptic('success'); }, children: [_jsxs("svg", { viewBox: "0 0 20 20", width: "16", height: "16", "aria-hidden": "true", focusable: "false", style: { marginRight: '0.4em', verticalAlign: '-0.2em' }, children: [_jsx("path", { d: "M10 2.5v10M6.5 6 10 2.5 13.5 6", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round" }), _jsx("path", { d: "M6 9H4.5v8.5h11V9H14", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinejoin: "round" })] }), "Share"] }));
}
