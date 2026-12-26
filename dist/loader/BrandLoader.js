import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const PX = { sm: 18, md: 32, lg: 56 };
/** The brand mark (`mark`, default /icon.svg), pulsing gently, with a word for screen readers. `inline` sits in a line of text or a button. */
export function BrandLoader({ size = 'md', label = 'Loading', inline = false, className = '', mark = '/icon.svg' }) {
    const px = PX[size];
    return (_jsxs("span", { className: `bl bl--${size}${inline ? ' bl--inline' : ''} ${className}`.trim(), role: "status", "data-testid": "brand-loader", children: [_jsx("span", { className: "bl__mark", "aria-hidden": "true", style: { width: px, height: px }, children: _jsx("img", { src: mark, width: px, height: px, alt: "", decoding: "async" }) }), _jsx("span", { className: "vh", children: label })] }));
}
/** One shimmering placeholder block (a line of text, a photo, a card). Sizes in CSS lengths. */
export function Shimmer({ w = '100%', h = '1em', r, className = '' }) {
    return _jsx("span", { className: `bl-sh ${className}`.trim(), "aria-hidden": "true", style: { width: w, height: h, ...(r ? { borderRadius: r } : {}) } });
}
