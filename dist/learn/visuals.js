import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ICONS } from "./icons.js";
const path = (name) => ICONS[name] ?? ICONS.check;
/** Words wrapped into lines of at most n characters (a long word stays whole). */
export function wrapLabel(s, n) {
    const out = [];
    let cur = '';
    for (const w of s.split(/\s+/).filter(Boolean)) {
        if (cur && (cur + ' ' + w).length > n) {
            out.push(cur);
            cur = w;
        }
        else
            cur = cur ? `${cur} ${w}` : w;
    }
    if (cur)
        out.push(cur);
    return out;
}
const mid = (s) => `lrm${[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}`;
function Glyph({ name, x, y, size }) {
    return _jsx("svg", { x: x, y: y, width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: _jsx("path", { d: path(name) }) });
}
export function FlowSvg({ v }) {
    const n = v.steps.length;
    const id = mid(v.heading + v.alt);
    const cw = 150, ch = 128, rh = 78;
    return (_jsxs("figure", { className: "lr-vis lr-vis--flow", children: [_jsx("figcaption", { className: "lr-vis__head", children: v.heading }), _jsxs("svg", { className: "lr-flow lr-flow--across", viewBox: `0 0 ${n * cw} ${ch}`, role: "img", "aria-label": v.alt, focusable: "false", children: [v.steps.map((s, i) => {
                        const cx = i * cw + cw / 2;
                        return (_jsxs("g", { children: [i > 0 && _jsx("path", { d: `M${cx - cw + 36} 40H${cx - 36}`, className: "lr-flow__line", markerEnd: `url(#${id}a)` }), _jsx("circle", { cx: cx, cy: 40, r: 26, className: "lr-flow__node" }), _jsx(Glyph, { name: s.icon, x: cx - 13, y: 27, size: 26 }), _jsx("text", { x: cx, y: 88, textAnchor: "middle", className: "lr-flow__label", children: wrapLabel(s.label, 17).slice(0, 3).map((l, k) => _jsx("tspan", { x: cx, dy: k === 0 ? 0 : 15, children: l }, k)) }), _jsx("text", { x: cx - 22, y: 18, className: "lr-flow__num", textAnchor: "middle", children: i + 1 })] }, i));
                    }), _jsx("defs", { children: _jsx("marker", { id: `${id}a`, viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto", children: _jsx("path", { d: "M1 1L9 5L1 9", className: "lr-flow__head" }) }) })] }), _jsxs("svg", { className: "lr-flow lr-flow--down", viewBox: `0 0 300 ${n * rh}`, role: "img", "aria-label": v.alt, focusable: "false", children: [v.steps.map((s, i) => {
                        const cy = i * rh + 36;
                        const lines = wrapLabel(s.label, 27).slice(0, 3);
                        return (_jsxs("g", { children: [i > 0 && _jsx("path", { d: `M34 ${cy - rh + 24}V${cy - 24}`, className: "lr-flow__line", markerEnd: `url(#${id}d)` }), _jsx("circle", { cx: 34, cy: cy, r: 22, className: "lr-flow__node" }), _jsx(Glyph, { name: s.icon, x: 22, y: cy - 12, size: 24 }), _jsx("text", { x: 72, y: cy - (lines.length - 1) * 7 + 5, className: "lr-flow__label", children: lines.map((l, k) => _jsx("tspan", { x: 72, dy: k === 0 ? 0 : 15, children: l }, k)) })] }, i));
                    }), _jsx("defs", { children: _jsx("marker", { id: `${id}d`, viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto", children: _jsx("path", { d: "M1 1L9 5L1 9", className: "lr-flow__head" }) }) })] })] }));
}
function Mark({ ok }) {
    return _jsx("svg", { className: `lr-mark ${ok ? 'lr-mark--ok' : 'lr-mark--no'}`, viewBox: "0 0 24 24", width: "20", height: "20", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: _jsx("path", { d: ok ? ICONS.check : ICONS.x }) });
}
export function DoDont({ v }) {
    return (_jsxs("figure", { className: "lr-vis lr-vis--dodont", "aria-label": v.alt, children: [_jsx("figcaption", { className: "lr-vis__head", children: v.heading }), _jsx("div", { className: "lr-dd", children: v.pairs.map((p, i) => (_jsxs("div", { className: "lr-dd__pair", style: { ['--i']: i }, children: [_jsxs("p", { className: "lr-dd__do", children: [_jsx(Mark, { ok: true }), _jsxs("span", { children: [_jsx("b", { children: "Do" }), " ", p.do] })] }), _jsxs("p", { className: "lr-dd__dont", children: [_jsx(Mark, { ok: false }), _jsxs("span", { children: [_jsx("b", { children: "Do not" }), " ", p.dont] })] })] }, i))) })] }));
}
export function IconList({ v }) {
    return (_jsxs("figure", { className: "lr-vis lr-vis--icons", "aria-label": v.alt, children: [_jsx("figcaption", { className: "lr-vis__head", children: v.heading }), _jsx("ul", { className: "lr-ic", children: v.items.map((it, i) => (_jsxs("li", { style: { ['--i']: i }, children: [_jsx("svg", { viewBox: "0 0 24 24", width: "26", height: "26", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: path(it.icon) }) }), _jsx("span", { children: it.text })] }, i))) })] }));
}
/** A screen with its pins numbered over it and the legend under it: lazy and sized (no layout jump). */
export function Pic({ v }) {
    return (_jsxs("figure", { className: "lr-vis lr-vis--pic", children: [_jsx("figcaption", { className: "lr-vis__head", children: v.heading }), _jsxs("div", { className: "lr-pic", style: { ['--ar']: v.w / v.h }, children: [_jsx("img", { src: v.src, alt: v.alt, width: v.w, height: v.h, loading: "lazy", decoding: "async", className: "lr-pic__img" }), v.pins?.map((p) => _jsx("span", { className: "lr-pin", style: { left: `${p.x}%`, top: `${p.y}%` }, "aria-hidden": "true", children: p.n }, p.n))] }), (v.pins?.length || v.text) ? _jsxs("ol", { className: "lr-legend", children: [v.pins?.map((p) => _jsxs("li", { children: [_jsx("span", { className: "lr-legend__n", "aria-hidden": "true", children: p.n }), p.label] }, p.n)), v.text && _jsx("li", { className: "lr-legend__text", children: v.text })] }) : null] }));
}
export function VisualView({ v }) {
    switch (v.kind) {
        case 'flow': return _jsx(FlowSvg, { v: v });
        case 'dodont': return _jsx(DoDont, { v: v });
        case 'icons': return _jsx(IconList, { v: v });
        case 'pic': return _jsx(Pic, { v: v });
        default: return null;
    }
}
