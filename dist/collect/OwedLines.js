import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** What a sum is made of (REQ-162), under the amount on the customer's pay page. `lines` is app.collect_lines; null draws nothing. Styles: @almash/kit/collect/collect.css. */
export function OwedLines({ lines, money, title = 'What this is for' }) {
    if (!lines?.length)
        return null;
    return (_jsxs("section", { className: "akc-lines", "aria-label": title, "data-testid": "owed-lines", children: [_jsx("h2", { children: title }), _jsx("dl", { children: lines.map((l, i) => _jsxs("div", { "data-total": l.total || undefined, children: [_jsx("dt", { children: l.label }), _jsx("dd", { children: money(l.cents) })] }, i)) })] }));
}
