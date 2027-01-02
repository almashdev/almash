import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from "../ui/Link.js";
import { asideRows } from "./aside.js";
import { CustomerButton } from "./CustomerButton.js";
/** Emails that were set aside (REQ-150): why, who, what and when, newest first, with one button for the customer who was put there by mistake.
 *  rows: app.inbound_mail_list('aside').rows. `customer` is a server action over app.inbound_mail_customer. The words are shown as plain text. */
export function MailAside({ rows, time, customer, older, look = {}, empty = 'No email is set aside.' }) {
    if (!rows.length)
        return _jsx("p", { className: look.empty, children: empty });
    return _jsxs(_Fragment, { children: [_jsx("ul", { className: look.list, "data-testid": "mail-aside", children: asideRows(rows).map((m) => (_jsxs("li", { className: look.row, children: [_jsx("p", { className: look.warn, children: m.reason }), _jsx("p", { className: look.title, style: { overflowWrap: 'anywhere' }, children: m.subject }), _jsx("p", { className: look.note, style: { overflowWrap: 'anywhere' }, children: [m.from, time(m.at)].join(' \u00b7 ') }), m.button ? _jsxs(_Fragment, { children: [_jsxs("details", { children: [_jsx("summary", { children: "Read" }), _jsx("p", { className: look.body, style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }, children: m.body })] }), _jsx(CustomerButton, { id: m.id, customer: customer, className: look.main, note: look.note })] }) : null] }, m.id))) }), older ? _jsx("p", { className: look.note, children: _jsx(Link, { href: older, children: "Older emails" }) }) : null] });
}
