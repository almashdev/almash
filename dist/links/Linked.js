import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { Fragment } from 'react';
import { linkParts } from './parts';
/** Words a person wrote, with their web addresses as links that open beside the page. */
export function Linked({ children, className = 'underline break-all' }) {
    return _jsx(_Fragment, { children: linkParts(children).map((p, i) => (p.href ? _jsx("a", { href: p.href, target: "_blank", rel: "noopener noreferrer nofollow", className: className, children: p.text }, i) : _jsx(Fragment, { children: p.text }, i))) });
}
