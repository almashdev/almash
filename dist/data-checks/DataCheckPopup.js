'use client';
import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useState } from 'react';
import { detailCount, hasBlocking } from "./index.js";
// The data check pop-up (REQ-029): names exactly what looks wrong on a record and how to fix it, on the record's page
// and in the person's own portal. A blocking issue cannot be closed; a warning can be closed for now. `answers` holds the
// business's own controls for each warning by its key (Remind me later, It is correct with the reason: forms posting to
// server actions that call app.data_check_answer_do; a map of elements, so a server component can pass it), `children`
// any links under the list. Styles: import '@almash/kit/data-checks/data-checks.css'
// once in the frame; set --akdc-* (or the brand's --brand, --line tokens) to match the brand.
export function DataCheckPopup({ issues, who, answers, children }) {
    const blocking = hasBlocking(issues);
    const [open, setOpen] = useState(true);
    if (!issues.length)
        return null;
    if (!open)
        return _jsx("p", { className: "akdc-reopen", children: _jsxs("button", { type: "button", className: "akdc-btn", onClick: () => setOpen(true), children: [detailCount(issues.length), " to check on ", who] }) });
    return (_jsxs("div", { role: "alertdialog", "aria-modal": "false", "aria-labelledby": "akdc-title", "data-testid": "data-check", className: blocking ? 'akdc akdc--blocking' : 'akdc', children: [_jsxs("h2", { id: "akdc-title", className: "akdc-title", children: [blocking ? 'Fix before going on' : 'Please check', ": ", who] }), _jsx("ul", { className: "akdc-list", children: issues.map((i) => (_jsxs("li", { "data-check": i.key, children: [_jsxs("p", { className: "akdc-msg", children: [i.severity === 'blocking' ? 'Must fix: ' : '', i.message] }), i.fix ? _jsx("p", { className: "akdc-fix", children: i.fix }) : null, answers?.[i.key] && i.severity !== 'blocking' ? _jsx("div", { className: "akdc-answer", children: answers[i.key] }) : null] }, i.key))) }), children ? _jsx("div", { className: "akdc-more", children: children }) : null, !blocking ? _jsx("button", { type: "button", className: "akdc-btn", onClick: () => setOpen(false), children: "Close for now" }) : null] }));
}
