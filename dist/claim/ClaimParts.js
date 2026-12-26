'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useRef, useState } from 'react';
import { DOC_MAX, DOC_TYPES, PASSWORD_MIN, STEP_TITLE, passwordProblem, stepLine, stepsOf } from "./model.js";
function useSend(action, w, done) {
    const [busy, setBusy] = useState(false), [said, setSaid] = useState(null);
    const send = async (fd) => {
        setBusy(true);
        setSaid(null);
        let r;
        try {
            r = await action(fd);
        }
        catch {
            r = { ok: false, message: w.failed };
        }
        if (r.ok && r.go) {
            window.location.assign(r.go);
            return;
        } // a whole page: the new session counts everywhere
        setBusy(false);
        setSaid(r);
        if (r.ok)
            done?.(r);
    };
    return { busy, said, send, refuse: (message) => setSaid({ ok: false, message }) };
}
const Foot = ({ s, w, label, quiet }) => (_jsxs(_Fragment, { children: [s.said?.message ? _jsx("p", { className: `clm-said${s.said.ok ? '' : ' clm-bad'}`, role: s.said.ok ? 'status' : 'alert', children: s.said.message }) : null, _jsx("button", { className: `clm-btn${quiet ? ' clm-quiet' : ''}`, disabled: s.busy, "aria-busy": s.busy, children: s.busy ? w.working : label })] }));
const on = (s, check) => (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget), bad = check?.(fd);
    if (bad)
        s.refuse(bad);
    else
        void s.send(fd);
};
const Field = ({ label, hint, children }) => _jsxs("label", { className: "clm-field", children: [_jsx("span", { children: label }), children, hint ? _jsx("small", { children: hint }) : null] });
/** "Claim this business": the address, and after it the one answer everybody gets, with the way for a document. `children`: the brand's bot check. */
export function ClaimStart({ slug, start, sendDoc, words: w, children }) {
    const [key, setKey] = useState(null), s = useSend(start, w, (r) => setKey(r.key ?? '')), d = useSend(sendDoc, w), box = useRef(null);
    if (key !== null)
        return (_jsxs("div", { className: "clm", ref: box, "data-testid": "claim-sent", children: [_jsx("p", { className: "clm-said", role: "status", children: w.answer }), d.said?.ok ? _jsx("p", { className: "clm-said", role: "status", children: d.said.message ?? w.docDone }) : _jsxs("form", { className: "clm-form clm-line", "data-testid": "claim-doc", onSubmit: on(d, (fd) => { const f = fd.get('doc'); return !(f instanceof File) || !f.size ? 'Choose a file first.' : f.size > DOC_MAX ? 'That file is over 10 MB.' : ''; }), children: [_jsx("h2", { children: w.docTitle }), _jsx("p", { children: w.docLead }), _jsx("input", { type: "hidden", name: "key", value: key }), _jsx(Field, { label: w.doc, children: _jsx("input", { type: "file", name: "doc", accept: DOC_TYPES.join(','), required: true }) }), _jsx(Foot, { s: d, w: w, label: w.docSend, quiet: true })] })] }));
    return (_jsxs("form", { className: "clm clm-form", "data-testid": "claim-start", onSubmit: on(s), children: [_jsx("input", { type: "hidden", name: "slug", value: slug }), _jsx(Field, { label: w.email, hint: w.emailHint, children: _jsx("input", { type: "email", name: "email", autoComplete: "email", maxLength: 200, required: true }) }), _jsx(Field, { label: w.name, children: _jsx("input", { type: "text", name: "name", autoComplete: "name", minLength: 2, maxLength: 80, required: true }) }), children, _jsx(Foot, { s: s, w: w, label: w.send })] }));
}
/** The page of an emailed link. Opening it changes nothing (mail scanners open links): the button does. */
export function ClaimLink({ token, view, enter, again, words: w }) {
    const s = useSend(view.state === 'again' ? again : enter, w);
    return (_jsxs("form", { className: "clm clm-form", "data-testid": `claim-${view.state}`, onSubmit: on(s), children: [_jsx("input", { type: "hidden", name: "token", value: token }), _jsx("p", { children: view.state === 'again' ? w.againLead(view.mail) : w.openLead }), s.said?.ok ? _jsx("p", { className: "clm-said", role: "status", children: s.said.message ?? w.againDone }) : _jsx(Foot, { s: s, w: w, label: view.state === 'again' ? w.again : view.started ? w.goOn : w.open })] }));
}
/** The steps: details, password (when this address has none), terms. The server saves each one and says which is next. */
export function ClaimStepForms({ state, save, words: w }) {
    const [back, setBack] = useState(false), step = back ? 'details' : state.step, steps = stepsOf(state), at = steps.indexOf(step), id = useId();
    const s = useSend(save, w), [seen, setSeen] = useState(false), d = state.details;
    return (_jsxs("section", { className: "clm", "aria-labelledby": id, "data-testid": "claim-steps", children: [_jsx("ol", { className: "clm-steps", "aria-label": stepLine(state, step), children: steps.map((x, i) => _jsxs("li", { "aria-current": x === step ? 'step' : undefined, "data-done": i < at || undefined, children: [_jsx("span", { "aria-hidden": "true", children: i < at ? '\u2713' : i + 1 }), STEP_TITLE[x]] }, x)) }), _jsx("h2", { id: id, children: STEP_TITLE[step] }), _jsxs("form", { className: "clm-form", onSubmit: on(s, (fd) => (step === 'password' ? passwordProblem(String(fd.get('password') ?? '')) : '')), children: [_jsx("input", { type: "hidden", name: "step", value: step }), step === 'details' ? _jsxs(_Fragment, { children: [_jsx(Field, { label: w.yourName, children: _jsx("input", { name: "name", autoComplete: "name", defaultValue: d.name ?? '', minLength: 2, maxLength: 80, required: true }) }), _jsx(Field, { label: w.businessName, children: _jsx("input", { name: "business", autoComplete: "organization", defaultValue: d.business ?? '', minLength: 2, maxLength: 120, required: true }) }), _jsx(Field, { label: w.phone, children: _jsx("input", { name: "phone", type: "tel", autoComplete: "tel", defaultValue: d.phone ?? '', maxLength: 40 }) }), _jsx(Field, { label: w.about, children: _jsx("textarea", { name: "about", defaultValue: d.about ?? '', maxLength: 1000, rows: 3 }) })] }) : step === 'password' ? _jsxs(_Fragment, { children: [_jsx("input", { type: "hidden", name: "username", autoComplete: "username", value: state.email, readOnly: true }), _jsx(Field, { label: w.password, hint: w.passwordHint, children: _jsxs("span", { className: "clm-pass", children: [_jsx("input", { name: "password", type: seen ? 'text' : 'password', autoComplete: "new-password", minLength: PASSWORD_MIN, maxLength: 200, required: true }), _jsx("button", { type: "button", onClick: () => setSeen(!seen), children: seen ? w.hide : w.show })] }) })] }) : _jsxs(_Fragment, { children: [_jsx("input", { type: "hidden", name: "sha256", value: state.terms.sha256 }), _jsx("div", { className: "clm-terms", tabIndex: 0, role: "group", "aria-label": "Terms", children: state.terms.body.split(/\n{2,}/).map((p, i) => _jsx("p", { children: p }, i)) }), _jsxs("label", { className: "clm-check", children: [_jsx("input", { type: "checkbox", name: "agree", required: true }), _jsx("span", { children: w.agree })] }), _jsx(Field, { label: w.sign, children: _jsx("input", { name: "signed", autoComplete: "off", minLength: 2, maxLength: 80, required: true }) })] }), _jsx(Foot, { s: s, w: w, label: step === 'terms' ? w.finish : w.next }), step !== 'details' ? _jsx("button", { type: "button", className: "clm-link", onClick: () => setBack(true), children: w.back }) : null] }, step), _jsxs("p", { className: "clm-note", children: [w.signInWith, " ", _jsx("strong", { children: state.email }), ". ", w.fixed] }), _jsx("p", { className: "clm-note", children: w.saved })] }));
}
