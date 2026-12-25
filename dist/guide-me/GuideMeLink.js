'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { GUIDE_START_EVENT } from "./engine.js";
// "Guide me through this" (kit guide-me; reference platform 3950): a small link on a workflow's page that starts its walkthrough right there. The
// coach (GuideMe, in the portal's header) only starts a workflow the person's functions may run.
export function GuideMeLink({ flow, label = 'Guide me through this', className = '' }) {
    return (_jsxs("button", { type: "button", className: `gm-link ${className}`, onClick: () => window.dispatchEvent(new CustomEvent(GUIDE_START_EVENT, { detail: { flow } })), "data-testid": `guide-me-link-${flow}`, children: [_jsxs("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "8.5" }), _jsx("path", { d: "M15.5 8.5l-2 5-5 2 2-5z" })] }), label] }));
}
