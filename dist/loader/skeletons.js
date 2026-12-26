import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { BrandLoader, Shimmer } from "./BrandLoader.js";
function Head({ wide = false, mark }) {
    return (_jsxs("div", { className: "skp__head", children: [_jsx(BrandLoader, { size: "sm", mark: mark }), _jsxs("div", { className: "skp__title", children: [_jsx(Shimmer, { w: wide ? '46%' : '32%', h: "1.9rem" }), _jsx(Shimmer, { w: "58%", h: "0.9rem" })] })] }));
}
const Lines = ({ n, w = ['92%', '78%', '64%'] }) => _jsx(_Fragment, { children: Array.from({ length: n }, (_, i) => _jsx(Shimmer, { w: w[i % w.length], h: "0.85rem" }, i)) });
const Card = ({ h = '9rem', children }) => _jsx("div", { className: "skp__card", style: { minHeight: h }, children: children ?? _jsx(Lines, { n: 4 }) });
/** The page-shaped skeleton. `testId` lets a test tell the shapes apart. */
export function PageSkeleton({ shape, mark }) {
    return (_jsx("div", { className: `skp skp--${shape}`, "aria-busy": "true", "data-testid": `skeleton-${shape}`, "data-skeleton": shape, children: body(shape, mark) }));
}
function body(shape, mark) {
    switch (shape) {
        case 'dashboard':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsx("div", { className: "skp__tiles", children: [0, 1, 2, 3].map((i) => _jsxs(Card, { h: "5.5rem", children: [_jsx(Shimmer, { w: "40%", h: "1.6rem" }), _jsx(Shimmer, { w: "70%", h: "0.8rem" })] }, i)) }), _jsxs("div", { className: "skp__split", children: [_jsx(Card, { h: "22rem", children: _jsx(Lines, { n: 9 }) }), _jsx(Card, { h: "16rem", children: _jsx(Lines, { n: 6 }) })] })] });
        case 'table':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsxs("div", { className: "skp__bar", children: [_jsx(Shimmer, { w: "16rem", h: "2.5rem" }), _jsx(Shimmer, { w: "6rem", h: "2.5rem", r: "999px" }), _jsx(Shimmer, { w: "6rem", h: "2.5rem", r: "999px" }), _jsx(Shimmer, { w: "6rem", h: "2.5rem", r: "999px" })] }), _jsx("div", { className: "skp__card skp__rows", children: Array.from({ length: 9 }, (_, i) => _jsxs("div", { className: "skp__row", children: [_jsx(Shimmer, { w: "18%", h: "0.9rem" }), _jsx(Shimmer, { w: "30%", h: "0.9rem" }), _jsx(Shimmer, { w: "16%", h: "0.9rem" }), _jsx(Shimmer, { w: "12%", h: "0.9rem" })] }, i)) })] });
        case 'calendar':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsxs("div", { className: "skp__bar", children: [_jsx(Shimmer, { w: "10rem", h: "2.5rem" }), _jsx(Shimmer, { w: "7rem", h: "2.5rem" }), _jsx(Shimmer, { w: "7rem", h: "2.5rem" })] }), _jsx("div", { className: "skp__card skp__cal", children: Array.from({ length: 10 }, (_, i) => _jsxs("div", { className: "skp__calrow", children: [_jsx(Shimmer, { w: "100%", h: "1.1rem" }), _jsx(Shimmer, { w: `${30 + ((i * 23) % 50)}%`, h: "1.1rem", r: "4px", className: "skp__calbar" })] }, i)) })] });
        case 'detail':
            return _jsxs(_Fragment, { children: [_jsx(Head, { wide: true, mark: mark }), _jsxs("div", { className: "skp__split", children: [_jsxs("div", { className: "skp__stack", children: [_jsx(Card, { h: "12rem" }), _jsx(Card, { h: "10rem" }), _jsx(Card, { h: "8rem" })] }), _jsxs("div", { className: "skp__stack", children: [_jsx(Card, { h: "14rem" }), _jsx(Card, { h: "7rem" })] })] })] });
        case 'form':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsxs("div", { className: "skp__card skp__form", children: [[0, 1, 2, 3, 4].map((i) => _jsxs("div", { className: "skp__field", children: [_jsx(Shimmer, { w: "30%", h: "0.8rem" }), _jsx(Shimmer, { w: "100%", h: "2.75rem" })] }, i)), _jsx(Shimmer, { w: "9rem", h: "2.75rem", r: "999px" })] })] });
        case 'hero':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsx(Shimmer, { w: "100%", h: "12rem", r: "16px" }), _jsx("div", { className: "skp__tiles", children: [0, 1, 2, 3].map((i) => _jsx(Card, { h: "5rem", children: _jsx(Shimmer, { w: "45%", h: "1.4rem" }) }, i)) }), _jsx(Card, { h: "10rem" })] });
        case 'cards':
            return _jsxs(_Fragment, { children: [_jsx(Head, { mark: mark }), _jsxs("div", { className: "skp__stack", children: [_jsx(Card, { h: "8rem" }), _jsx(Card, { h: "8rem" }), _jsx(Card, { h: "8rem" })] })] });
        case 'home':
            return _jsxs(_Fragment, { children: [_jsx(Shimmer, { w: "100%", h: "min(62vh, 34rem)", r: "0" }), _jsx("div", { className: "skp__wrap", children: _jsx("div", { className: "skp__grid", children: [0, 1, 2].map((i) => _jsxs("div", { className: "skp__stack", children: [_jsx(Shimmer, { w: "100%", h: "11rem", r: "8px" }), _jsx(Lines, { n: 2 })] }, i)) }) })] });
        case 'models':
            return _jsxs("div", { className: "skp__wrap", children: [_jsx(Head, { mark: mark }), _jsxs("div", { className: "skp__bar", children: [_jsx(Shimmer, { w: "14rem", h: "2.75rem" }), _jsx(Shimmer, { w: "8rem", h: "2.75rem" })] }), _jsx("div", { className: "skp__grid", children: Array.from({ length: 6 }, (_, i) => _jsxs("div", { className: "skp__stack", children: [_jsx(Shimmer, { w: "100%", h: "12rem", r: "8px" }), _jsx(Shimmer, { w: "70%", h: "1.1rem" }), _jsx(Shimmer, { w: "40%", h: "0.9rem" })] }, i)) })] });
        case 'model':
            return _jsx("div", { className: "skp__wrap", children: _jsxs("div", { className: "skp__split skp__split--model", children: [_jsxs("div", { className: "skp__stack", children: [_jsx(Shimmer, { w: "100%", h: "min(52vh, 28rem)", r: "8px" }), _jsx("div", { className: "skp__thumbs", children: [0, 1, 2, 3].map((i) => _jsx(Shimmer, { w: "100%", h: "4.5rem", r: "6px" }, i)) }), _jsx(Lines, { n: 5 })] }), _jsxs("div", { className: "skp__card skp__stack", children: [_jsx(BrandLoader, { size: "sm", mark: mark }), _jsx(Shimmer, { w: "60%", h: "1.8rem" }), _jsx(Shimmer, { w: "40%", h: "1.2rem" }), _jsx(Shimmer, { w: "100%", h: "2.75rem" }), _jsx(Shimmer, { w: "100%", h: "2.75rem" }), _jsx(Shimmer, { w: "100%", h: "3rem", r: "999px" })] })] }) });
        default:
            return _jsxs("div", { className: "skp__wrap", children: [_jsx(Head, { wide: true, mark: mark }), _jsx(Shimmer, { w: "100%", h: "14rem", r: "8px" }), _jsx("div", { className: "skp__stack", children: _jsx(Lines, { n: 6 }) })] });
    }
}
