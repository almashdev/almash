import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The line at the foot of a free page (REQ-115). Show it when app.plan_allows(subject, 'no_badge') is false; `show` is that answer, so
// a page cannot forget to ask. `href` is the brand's own address with the page's handle in it, so a visitor who follows it is counted.
export function PlanBadge({ show, brand, href }) {
    if (!show)
        return null;
    return _jsx("p", { className: "akpl-badge", "data-testid": "plan-badge", children: _jsxs("a", { href: href, children: ["Powered by ", _jsx("strong", { children: brand })] }) });
}
