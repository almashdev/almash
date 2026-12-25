import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Ico } from './icons';
import { VizChart, VizChips, VizGauge, VizSpecs, VizStats, VizSwatches, VizTimeline } from './Viz';
// REQ-081: an SEO page's data as a board: the key figures first ("At a glance": a score dial and the tiles each section
// marks as key), then one card per section (icon, heading, picture, first paragraph; the rest of the text and a long table
// under "Read more", in the page either way). Headings are h2 (the page's h1 is above). Questions go in VizFaq at the foot.
export function VizBoard({ sections, glanceTitle = 'At a glance', idPrefix = 'vz' }) {
    if (!sections.length)
        return null;
    const seen = new Set();
    const glance = [];
    for (const s of sections)
        for (const x of s.stats ?? []) {
            const k = `${x.label}|${x.value}`;
            if (x.key && !seen.has(k) && glance.length < 8) {
                seen.add(k);
                glance.push({ ...x, icon: x.icon ?? s.icon });
            }
        }
    const score = sections.find((s) => s.gauge)?.gauge;
    const showGlance = glance.length >= 3 || (!!score && glance.length > 0);
    // a tile the band already shows is not drawn again in its card
    const shown = showGlance ? seen : new Set();
    return (_jsxs("div", { className: "vz", "data-testid": "viz-board", children: [showGlance && (_jsxs("aside", { className: "vz-glance", "aria-labelledby": `${idPrefix}-glance`, children: [_jsx("h2", { id: `${idPrefix}-glance`, children: glanceTitle }), _jsxs("div", { className: "vz-glance__grid", children: [score && _jsx(VizGauge, { ...score }), _jsx(VizStats, { items: glance, glance: true })] })] })), _jsx("div", { className: "vz-board", children: sections.map((s) => _jsx(VizCard, { s: s, id: `${idPrefix}-${s.id}`, shown: shown }, s.id)) })] }));
}
const isPairs = (t) => !!t && t.head.length === 2 && t.rows.length <= 10 && t.rows.every((r) => (r[1] ?? '').length <= 70);
export function VizCard({ s: section, id, shown }) {
    const rest0 = section.stats?.filter((x) => !(x.key && shown?.has(`${x.label}|${x.value}`)));
    const s = { ...section, stats: rest0?.length ? rest0 : undefined };
    const pairs = isPairs(s.table);
    const covered = new Set((section.stats ?? []).map((x) => x.label.toLowerCase()));
    const specRows = pairs ? s.table.rows.filter((r) => !covered.has((r[0] ?? '').toLowerCase())) : [];
    const picture = !!(s.stats?.length || s.gauge || s.chart || s.swatches?.length || s.timeline?.length || specRows.length);
    const table = s.table && !pairs ? s.table : null;
    const tableBelow = !!table && picture;
    const wide = !!(s.timeline?.length || (table && !tableBelow) || (s.chart && s.chart.bars.length > 6) || (s.links?.length ?? 0) > 6 || (s.stats?.length ?? 0) > 4);
    const [lead, ...rest] = s.paras;
    const cut = s.heading.indexOf(': ');
    const head = cut > 0 ? _jsxs(_Fragment, { children: [_jsxs("span", { className: "vz-card__pre", children: [s.heading.slice(0, cut), _jsx("span", { className: "vz-vh", children: ": " })] }), _jsx("span", { children: s.heading.slice(cut + 2) })] }) : _jsx("span", { children: s.heading });
    return (_jsxs("section", { className: `vz-card${wide ? ' vz-card--wide' : ''}`, "aria-labelledby": id, "data-viz-section": s.id, children: [_jsxs("header", { className: "vz-card__head", children: [_jsx("span", { className: "vz-card__ico", "aria-hidden": "true", children: _jsx(Ico, { name: s.icon }) }), _jsx("h2", { id: id, children: head })] }), s.gauge && _jsx(VizGauge, { ...s.gauge }), s.stats && _jsx(VizStats, { items: s.stats }), specRows.length > 0 && _jsx(VizSpecs, { rows: specRows }), s.chart && _jsx(VizChart, { c: s.chart }), s.swatches && _jsx(VizSwatches, { items: s.swatches }), s.timeline && _jsx(VizTimeline, { items: s.timeline }), table && !tableBelow && _jsx(Table, { t: table, label: s.heading }), lead && _jsx("p", { className: "vz-card__lead", children: lead }), (rest.length > 0 || tableBelow) && (_jsxs("details", { className: "vz-more", children: [_jsx("summary", { children: rest.length ? 'Read more' : 'See the full table' }), _jsxs("div", { className: "vz-more__body", children: [rest.map((p, k) => _jsx("p", { children: p }, k)), tableBelow && _jsx(Table, { t: table, label: s.heading })] })] })), s.links && s.links.length > 0 && _jsx(VizChips, { links: s.links, label: s.heading })] }));
}
function Table({ t, label }) {
    return (_jsx("div", { className: "vz-table", tabIndex: 0, role: "region", "aria-label": label, children: _jsxs("table", { children: [_jsx("thead", { children: _jsx("tr", { children: t.head.map((x) => _jsx("th", { scope: "col", children: x }, x)) }) }), _jsx("tbody", { children: t.rows.map((r, n) => _jsx("tr", { children: r.map((x, k) => (k === 0 ? _jsx("th", { scope: "row", children: x }, k) : _jsx("td", { "data-label": t.head[k] ?? '', children: x }, k))) }, n)) })] }) }));
}
/** The questions, compact at the foot of the page: two columns on a wide screen. */
export function VizFaq({ items, title = 'Questions', id = 'vz-faq' }) {
    if (!items.length)
        return null;
    return (_jsxs("section", { className: "vz-faq", "aria-labelledby": id, children: [_jsx("h2", { id: id, children: title }), _jsx("div", { className: "vz-faq__list", children: items.map((q) => _jsxs("details", { children: [_jsx("summary", { children: q.question }), _jsx("p", { children: q.answer })] }, q.question)) })] }));
}
