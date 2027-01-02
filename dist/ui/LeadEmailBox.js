'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
// Write to a lead from the site, in place of a mailto link (REQ-112, reference platform REQ-1280). The address is a button; it opens a
// subject and a message, and the email goes out in the brand's own look. What was typed stays when the send is refused.
// Styles: @almash/kit/ui/lead-email.css. `send` is the brand's server action (kit email, sendLeadEmail).
// `add` is the brand's server action for app.lead_email_add: a lead who left no address (somebody who called) gets a field for it here.
export function LeadEmailBox({ to, add, ...rest }) {
    return to ? _jsx(Write, { to: to, ...rest }) : add ? _jsx(AddEmail, { add: add }) : null;
}
function AddEmail({ add }) {
    const id = useId(), router = useRouter(), [email, setEmail] = useState(''), [said, setSaid] = useState(null), [busy, go] = useTransition();
    const submit = () => go(async () => {
        if (!email.trim())
            return setSaid({ ok: false, message: 'Type their email address first.' });
        const r = await add(email).catch(() => ({ ok: false, message: 'The address was not saved. Check your connection and save it again.' }));
        setSaid(r);
        if (r.ok)
            router.refresh();
    });
    return (_jsxs("form", { className: "lem lem__box", noValidate: true, "data-testid": "lead-email-add", onSubmit: (e) => { e.preventDefault(); if (!busy)
            submit(); }, children: [_jsx("label", { htmlFor: `${id}-e`, children: "Their email address" }), _jsx("input", { id: `${id}-e`, type: "email", inputMode: "email", autoComplete: "off", maxLength: 254, value: email, onChange: (e) => setEmail(e.target.value) }), _jsx("button", { type: "submit", className: "lem__send", disabled: busy, children: busy ? 'Saving' : 'Save email address' }), said && _jsx("p", { role: said.ok ? 'status' : 'alert', className: said.ok ? 'lem__ok' : 'lem__bad', children: said.message })] }));
}
function Write({ to, send, subject: start = '', signature }) {
    const id = useId(), router = useRouter(), [open, setOpen] = useState(false), [subject, setSubject] = useState(start), [body, setBody] = useState(''), [said, setSaid] = useState(null), [busy, go] = useTransition();
    const missing = [!subject.trim() && 'a subject', body.trim().length < 2 && 'a message'].filter(Boolean).join(' and ');
    const submit = () => go(async () => {
        if (missing)
            return setSaid({ ok: false, message: `Write ${missing} first.` });
        const r = await send({ subject, body }).catch(() => ({ ok: false, message: 'The email was not sent. Check your connection and send it again.' }));
        setSaid(r);
        if (r.ok) {
            setBody('');
            setSubject(start);
            setOpen(false);
            router.refresh();
        }
    });
    return (_jsxs("div", { className: "lem", "data-testid": "lead-email", children: [_jsx("button", { type: "button", className: "lem__to", "aria-expanded": open, "aria-controls": `${id}-box`, onClick: () => { setOpen(!open); setSaid(null); }, children: open ? 'Close' : `Email ${to}` }), open && (_jsxs("form", { id: `${id}-box`, className: "lem__box", noValidate: true, onSubmit: (e) => { e.preventDefault(); if (!busy)
                    submit(); }, children: [_jsx("label", { htmlFor: `${id}-s`, children: "Subject" }), _jsx("input", { id: `${id}-s`, value: subject, maxLength: 200, onChange: (e) => setSubject(e.target.value), autoFocus: true }), _jsxs("label", { htmlFor: `${id}-b`, children: ["Message to ", to] }), _jsx("textarea", { id: `${id}-b`, value: body, rows: 7, maxLength: 20000, onChange: (e) => setBody(e.target.value) }), signature && _jsxs("p", { className: "lem__sign", children: ["Signed: ", signature] }), _jsx("button", { type: "submit", className: "lem__send", disabled: busy, children: busy ? 'Sending' : 'Send email' })] })), said && _jsx("p", { role: said.ok ? 'status' : 'alert', className: said.ok ? 'lem__ok' : 'lem__bad', children: said.message })] }));
}
