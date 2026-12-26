import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { DAYS, upsellText } from "./index.js";
export function UpsellNudge({ u, unit = DAYS, onAdd, className, buttonClassName }) {
    if (!u)
        return null;
    const w = upsellText(u, unit);
    return (_jsxs("p", { className: className, "data-testid": "estimate-upsell", role: "status", children: [_jsx("span", { children: w.text }), onAdd && _jsx("button", { type: "button", className: buttonClassName, onClick: () => onAdd(u.addUnits), "data-testid": "estimate-upsell-add", children: w.button })] }));
}
