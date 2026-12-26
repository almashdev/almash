import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ago, HEALTH_WORDS, replyHealth } from "./model.js";
/** REQ-108: the Reply channels matrix for a brand's Admin. Server component; the brand passes app.reply_channel_matrix. */
export function ReplyChannelsTable({ rows, now = new Date() }) {
    return (_jsx("div", { className: "rw", role: "region", tabIndex: 0, "aria-label": "Reply channels", children: _jsxs("table", { className: "rw__table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Channel" }), _jsx("th", { scope: "col", children: "State" }), _jsx("th", { scope: "col", children: "Last message in" }), _jsx("th", { scope: "col", children: "Last reply" }), _jsx("th", { scope: "col", children: "Answered this week by" }), _jsx("th", { scope: "col", children: "Waiting over the limit" })] }) }), _jsx("tbody", { children: rows.map((r) => {
                        const h = replyHealth(r);
                        return (_jsxs("tr", { className: `rw__row rw__row--${h}`, children: [_jsx("th", { scope: "row", children: r.label }), _jsxs("td", { "data-label": "State", children: [HEALTH_WORDS[h], r.missing && !r.connected ? _jsxs("span", { className: "rw__missing", children: [" (", r.missing, ")"] }) : null] }), _jsx("td", { "data-label": "Last message in", children: ago(r.last_in, now) }), _jsx("td", { "data-label": "Last reply", children: ago(r.last_reply, now) }), _jsxs("td", { "data-label": "Answered this week by", children: [r.code_7d, " by code, ", r.assistant_7d, " by the assistant, ", r.person_7d, " by a person"] }), _jsxs("td", { "data-label": "Waiting over the limit", children: [r.unanswered, " (over ", r.window_minutes, " min)"] })] }, r.channel));
                    }) })] }) }));
}
