import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The body of the answer pages. The business puts it in its own page frame (one h1, its own breadcrumbs) and passes its own
// button class; styles: @almash/kit/answers/answers.css, which takes colours and fonts from the page around it.
import Link from 'next/link';
import { answerPath } from "./index.js";
export function AnswerBody({ page, all, button }) {
    const [first, ...rest] = page.links;
    const at = all.findIndex((a) => a.slug === page.slug);
    // the next four in the list, around the end: every answer is linked from four others
    const more = all.length > 1 ? Array.from({ length: Math.min(4, all.length - 1) }, (_, i) => all[(at + 1 + i) % all.length]) : [];
    return (_jsxs("div", { className: "ans", children: [_jsx("p", { className: "ans-first", children: page.answer }), first ? _jsx("p", { className: "ans-act", children: _jsx(Link, { className: button, href: first[1], children: first[0] }) }) : null, page.parts.map((p) => (_jsxs("section", { children: [_jsx("h2", { children: p.heading }), p.text ? _jsx("p", { children: p.text }) : null, p.points?.length ? _jsx("ul", { children: p.points.map((x) => _jsx("li", { children: x }, x)) }) : null, p.steps?.length ? _jsx("ol", { children: p.steps.map((x) => _jsx("li", { children: x }, x)) }) : null] }, p.heading))), rest.length ? _jsxs("section", { children: [_jsx("h2", { children: "Go further" }), _jsx("ul", { children: rest.map(([label, href]) => _jsx("li", { children: _jsx(Link, { href: href, children: label }) }, href)) })] }) : null, more.length ? _jsxs("section", { children: [_jsx("h2", { children: "More answers" }), _jsx("ul", { children: more.map((a) => _jsx("li", { children: _jsx(Link, { href: answerPath(a), children: a.question }) }, a.slug)) })] }) : null] }));
}
/** The list at /answers: every question with its answer. */
export function AnswerList({ all }) {
    return (_jsx("div", { className: "ans", children: all.map((a) => _jsxs("section", { children: [_jsx("h2", { children: _jsx(Link, { href: answerPath(a), children: a.question }) }), _jsx("p", { children: a.answer })] }, a.slug)) }));
}
