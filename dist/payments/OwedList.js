import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from "../ui/Link.js";
import { owedDue, owedTotal } from "./owed.js";
/** Still to pay (REQ-112): every open amount with its own Pay button, and the total when there are two or more. Nothing owed: nothing is
 *  drawn. The amount shown is the database's; the server works it out again when Pay is pressed. */
export function OwedList({ rows, money, day, renderPay, look = {}, id = 'owed' }) {
    if (!rows.length)
        return null;
    const total = owedTotal(rows);
    return (_jsxs("section", { id: id, className: look.box, "aria-labelledby": `${id}-h`, "data-testid": "owed", children: [_jsxs("div", { className: look.head, children: [_jsx("h2", { id: `${id}-h`, className: look.title, children: "Still to pay" }), total ? _jsxs("strong", { className: look.total, "data-testid": "owed-total", children: ["Total ", money(total.cents, total.currency)] }) : null] }), _jsx("ul", { className: look.list, children: rows.map((r) => (_jsxs("li", { className: look.row, "data-testid": `owed-${r.key}`, "data-overdue": r.overdue || undefined, children: [_jsxs("div", { className: look.text, children: [_jsxs("p", { className: look.name, children: [r.title, ": ", money(r.cents, r.currency)] }), r.note ? _jsx("p", { className: look.note, children: r.note }) : null, owedDue(r, day) ? _jsx("p", { className: r.overdue ? look.overdue : look.due, children: owedDue(r, day) }) : null, r.how ? _jsx("p", { className: look.how, children: r.how }) : null] }), r.how ? null : r.href ? _jsxs(Link, { className: look.pay, href: r.href, prefetch: false, children: ["Pay ", money(r.cents, r.currency)] }) : renderPay?.(r)] }, r.key))) })] }));
}
