import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { CALL_TAPS } from "./model.js";
// The result of a call in one tap (REQ-112). A server component for the lead's page, beside the call button: each button is one submit of
// the brand's own server action, which passes callTap(fd) to app.lead_outcome. The note comes first, because a tap sends at once. Only on a lead
// that is open: a result opens a won or lost one again.
export function CallResult({ id, act, hidden }) {
    return (_jsxs("form", { action: act, className: "akcr", "data-testid": "call-result", children: [_jsx("input", { type: "hidden", name: "id", value: id }), Object.entries(hidden ?? {}).map(([k, v]) => _jsx("input", { type: "hidden", name: k, value: v }, k)), _jsxs("fieldset", { children: [_jsx("legend", { children: "How did the call go?" }), _jsx("button", { type: "submit", disabled: true, hidden: true }), _jsxs("label", { children: ["Note (optional, before you tap)", _jsx("input", { name: "note", maxLength: 1500, autoComplete: "off" })] }), _jsx("div", { className: "akcr-taps", children: CALL_TAPS.map((t) => _jsxs("button", { type: "submit", name: "tap", value: t.key, children: [_jsx("b", { children: t.label }), _jsx("span", { children: t.next })] }, t.key)) })] })] }));
}
