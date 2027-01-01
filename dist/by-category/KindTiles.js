import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { kindLine, KIND_WORDS } from "./model.js";
/** Pick a kind, we pick the exact one. A tile is one link to the page with the kind chosen; a kind with nothing to sell is
 *  plain text that says so. Styles: by-category.css. */
export function KindTiles({ kinds, title, lead, words = KIND_WORDS }) {
    if (kinds.length === 0)
        return null;
    return (_jsxs("section", { className: "knd", "aria-labelledby": "knd-title", "data-testid": "kinds", children: [_jsx("h2", { id: "knd-title", children: title }), lead && _jsx("p", { className: "knd-lead", children: lead }), _jsx("ul", { children: kinds.map((k) => {
                    const body = _jsxs(_Fragment, { children: [_jsx("strong", { children: k.label }), k.open && k.line && _jsx("span", { children: k.line }), _jsx("span", { className: "knd-price", children: kindLine(k, words) })] });
                    return _jsx("li", { "data-open": k.open, children: k.open ? _jsx("a", { href: k.href, children: body }) : _jsx("div", { children: body }) }, k.code);
                }) })] }));
}
