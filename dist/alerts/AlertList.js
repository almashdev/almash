import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from 'next/link';
import { TIER_LABEL, ago } from "./types.js";
import { TONE_WORDS, groupPerson, hotOf } from "./person.js";
// The staff alerts list (REQ-112): one card a person, a line for each alert, and the score, colour band and reasons of a hot
// visitor. For a server page only: the rows carry the marks of `who`, which must not reach the browser (a client page gets
// the cards of `groupPerson`, made on the server); colours come from the tokens in alert-list.css. `acts` adds the brand's own
// buttons to a card (Mark read).
const clockOf = (iso, tz) => new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz });
export function AlertList({ items, empty, acts, timeZone = 'America/Toronto', now = Date.now() }) {
    if (!items.length)
        return _jsx("p", { className: "akal-empty", "data-testid": "alerts-empty", children: empty });
    return (_jsx("ul", { className: "akal", "data-testid": "alerts-list", children: groupPerson(items).map((g) => {
            const many = g.lines.length > 1, hot = g.lines.map(hotOf).filter((h) => h !== null).at(-1);
            return (_jsxs("li", { "data-row": g.id, className: `akal-card${g.unread ? ' is-unread' : ''}${g.tier === 'urgent' ? ' is-urgent' : ''}`, "data-testid": "alert-item", children: [_jsxs("div", { className: "akal-main", children: [_jsxs(Link, { prefetch: false, href: g.url || '/', className: "akal-title", children: [g.unread && _jsx("span", { className: "akal-vh", children: "Unread: " }), g.title] }), many && _jsxs("span", { className: "akal-n", children: [g.lines.length, " alerts in a row"] }), hot && (_jsxs("div", { className: `akal-hot akal-hot--${hot.tone}`, "data-testid": "alert-hot", children: [_jsxs("p", { className: "akal-score", children: [_jsx("b", { children: hot.score }), _jsx("span", { "aria-hidden": "true", children: "/100" }), _jsx("span", { className: "akal-vh", children: " out of 100," }), " ", _jsx("span", { className: "akal-band", children: TONE_WORDS[hot.tone] }), _jsx("span", { className: "akal-meter", "aria-hidden": "true", children: _jsx("span", { style: { width: `${hot.score}%` } }) })] }), hot.reasons.length > 0 && _jsx("ul", { className: "akal-why", "aria-label": "Why this visitor is hot", children: hot.reasons.map((r) => _jsx("li", { children: r }, r)) })] })), many ? (_jsx("ol", { className: "akal-lines", "aria-label": `${g.lines.length} alerts, oldest first`, children: g.lines.map((l) => _jsxs("li", { "data-row": l.id === g.id ? undefined : l.id, children: [_jsx("time", { dateTime: l.created_at, children: clockOf(l.created_at, timeZone) }), _jsxs("span", { children: [_jsx("b", { children: l.title }), " ", hotOf(l) ? null : l.body] })] }, l.id)) })) : g.body && !hot && _jsx("p", { className: "akal-body", children: g.body }), _jsxs("p", { className: "akal-meta", children: [g.tier && _jsx("span", { className: `akal-tier akal-tier--${g.tier}`, children: TIER_LABEL[g.tier] ?? g.tier }), _jsx("time", { dateTime: g.created_at, children: ago(g.created_at, now) })] })] }), acts && _jsx("div", { className: "akal-acts", children: acts(g) })] }, g.id));
        }) }));
}
