import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Ico } from './icons';
/** Stat tiles: an icon, the figure big, its unit small, what it is under it; a thin meter when the figure has a scale. */
export function VizStats({ items, glance }) {
    if (!items.length)
        return null;
    return (_jsx("ul", { className: `vz-stats${glance ? ' vz-stats--glance' : ''}`, "data-testid": glance ? 'viz-glance' : 'viz-stats', children: items.map((x) => (_jsxs("li", { className: "vz-stat", "data-text": !/^[$US]*[\d.,]+$/.test(x.value) ? 'yes' : undefined, children: [_jsx("span", { className: "vz-stat__ico", children: _jsx(Ico, { name: x.icon }) }), _jsxs("span", { className: "vz-stat__v", children: [_jsx("b", { children: x.value }), x.unit && _jsx("small", { children: x.unit })] }), _jsx("span", { className: "vz-stat__l", children: x.label }), typeof x.meter === 'number' && _jsx("span", { className: "vz-meter", "aria-hidden": "true", children: _jsx("span", { style: { '--w': `${Math.round(Math.max(0.04, Math.min(1, x.meter)) * 100)}%` } }) })] }, `${x.label}|${x.value}`))) }));
}
/** A score dial: a ring filled to value / max, the value in the middle (good from 70%, low under 40%; the number says it too). */
export function VizGauge({ value, max, label }) {
    const r = 52, c = 2 * Math.PI * r;
    const share = Math.max(0, Math.min(1, value / max));
    return (_jsxs("figure", { className: "vz-gauge", "data-band": share >= 0.7 ? 'good' : share >= 0.4 ? 'mid' : 'low', "data-testid": "viz-gauge", children: [_jsxs("svg", { viewBox: "0 0 128 128", "aria-hidden": "true", focusable: "false", children: [_jsx("circle", { cx: "64", cy: "64", r: r, className: "vz-gauge__track" }), _jsx("circle", { cx: "64", cy: "64", r: r, className: "vz-gauge__fill", strokeDasharray: `${(share * c).toFixed(1)} ${c.toFixed(1)}`, transform: "rotate(-90 64 64)" })] }), _jsxs("span", { className: "vz-gauge__n", children: [_jsx("b", { children: Math.round(value * 10) / 10 }), _jsxs("small", { children: ["of ", max] })] }), _jsx("figcaption", { children: label })] }));
}
const isYears = (c) => c.bars.length >= 4 && c.bars.every((b) => /^\d{4}$/.test(b.label));
/** A chart: years as columns (a trend reads left to right), anything else as ranked bars. */
export function VizChart({ c }) {
    const max = c.max ?? Math.max(...c.bars.map((b) => b.value), 0);
    if (!c.bars.length || max <= 0)
        return null;
    const w = (v) => `${Math.max(3, Math.round((100 * v) / max))}%`;
    if (isYears(c)) {
        const lo = Math.min(...c.bars.map((b) => b.value));
        return (_jsxs("figure", { className: "vz-cols", "data-testid": "viz-chart", children: [_jsx("figcaption", { children: c.caption }), _jsx("div", { className: "vz-cols__scroll", tabIndex: 0, role: "region", "aria-label": c.caption, children: _jsx("ol", { style: { '--n': c.bars.length }, children: c.bars.map((b) => (_jsxs("li", { "data-best": b.value === lo && /lower/i.test(c.caption) ? 'yes' : undefined, children: [_jsx("span", { className: "vz-cols__v", children: b.text }), _jsx("span", { className: "vz-cols__bar", style: { '--h': w(b.value) }, "aria-hidden": "true" }), _jsx("span", { className: "vz-cols__x", children: b.label })] }, b.label))) }) })] }));
    }
    return (_jsxs("figure", { className: "vz-bars", "data-testid": "viz-chart", children: [_jsx("figcaption", { children: c.caption }), _jsx("ul", { children: c.bars.map((b) => (_jsxs("li", { children: [_jsx("span", { className: "vz-bars__label", children: b.label }), _jsx("span", { className: "vz-bars__track", "aria-hidden": "true", children: _jsx("span", { className: "vz-bars__fill", style: { '--w': w(b.value) } }) }), _jsx("span", { className: "vz-bars__value", children: b.text })] }, b.label))) })] }));
}
// a colour name to a colour to draw: the most specific word first; a name with no colour word gets a neutral chip
const NAMED = [
    [/burgundy|maroon|wine|merlot/i, '#6d1a24'], [/navy|midnight blue|deep blue/i, '#1b2a4a'], [/sky|aqua|teal|turquoise|cyan|lagoon/i, '#3d9ab8'],
    [/white|pearl|ivory|snow|glacier|frost|alpine|chalk/i, '#f3f3f1'], [/black|ebony|onyx|obsidian|jet|raven/i, '#141414'],
    [/silver|platinum|steel|chrome|sterling/i, '#c3c6cb'], [/gr[ae]y|graphite|gunmetal|charcoal|titanium|slate|ash|cement/i, '#686d75'],
    [/red|ruby|crimson|scarlet|cherry|flame/i, '#b3121f'], [/blue|sapphire|cobalt|ocean|azure|indigo/i, '#1f4e9c'],
    [/green|emerald|olive|forest|army|moss|jade|lime/i, '#2f6b3f'], [/brown|bronze|copper|mocha|espresso|chestnut|cocoa|caramel/i, '#6b4a2f'],
    [/beige|sand|champagne|cream|tan|khaki|desert|almond/i, '#d6c5a1'], [/gold/i, '#c9a23f'], [/orange|sunset|tangerine|amber/i, '#e0701e'],
    [/yellow/i, '#e3c622'], [/purple|violet|plum|lavender|amethyst/i, '#5b3a7a'], [/pink|rose|blush|magenta/i, '#d9668f']
];
export const namedColour = (name) => NAMED.find(([re]) => re.test(name))?.[1] ?? null;
/** Colour swatches: a chip of the colour (given, else drawn from its name), the name, a code. */
export function VizSwatches({ items }) {
    if (!items.length)
        return null;
    return (_jsx("ul", { className: "vz-swatches", "data-testid": "viz-swatches", children: items.map((x) => {
            const c = x.colour ?? namedColour(x.name);
            return (_jsxs("li", { children: [_jsx("span", { className: "vz-swatch", "data-none": c ? undefined : 'yes', style: c ? { '--c': c } : undefined, "aria-hidden": "true" }), _jsxs("span", { children: [_jsx("b", { children: x.name }), x.code && _jsx("small", { children: x.code })] })] }, `${x.name}|${x.code ?? ''}`));
        }) }));
}
/** Dated rows (events, seasons, campaigns): the date as a chip, what it is, where. */
export function VizTimeline({ items }) {
    if (!items.length)
        return null;
    return (_jsx("ol", { className: "vz-time", "data-testid": "viz-timeline", children: items.map((x, i) => _jsxs("li", { children: [x.when && _jsx("span", { className: "vz-time__when", children: x.when }), _jsx("b", { children: x.href ? _jsx("a", { href: x.href, children: x.title }) : x.title }), x.sub && _jsx("span", { className: "vz-time__sub", children: x.sub })] }, `${x.title}|${i}`)) }));
}
/** Label and value pairs as spec tiles. */
export function VizSpecs({ rows }) {
    if (!rows.length)
        return null;
    return _jsx("dl", { className: "vz-specs", "data-testid": "viz-specs", children: rows.map(([k, v]) => _jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { children: v })] }, k)) });
}
/** Links as chips. */
export function VizChips({ links, label }) {
    if (!links.length)
        return null;
    const chip = (l) => _jsx("li", { children: _jsxs("a", { href: l.href, children: [l.label, _jsx(Ico, { name: "arrow" })] }) }, l.href);
    // a long list shows 8 and keeps the rest one tap away (in the page either way)
    return _jsxs("nav", { "aria-label": label, children: [_jsx("ul", { className: "vz-chips", children: links.slice(0, 8).map(chip) }), links.length > 10 && _jsxs("details", { className: "vz-more", children: [_jsxs("summary", { children: ["All ", links.length] }), _jsx("ul", { className: "vz-chips", children: links.slice(8).map(chip) })] }), links.length > 8 && links.length <= 10 && _jsx("ul", { className: "vz-chips", children: links.slice(8).map(chip) })] });
}
