'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { usePathname } from 'next/navigation';
import Link from "../ui/Link.js";
// A link with a filter or anchor in it (?type=hat, /#quote) is never the page you are on: only the path-only links mark current.
const here = (href, path) => !/[?#]/.test(href) && !!path && href === path;
const within = (it, path) => here(it.href, path) || !!it.children?.some((c) => here(c.href, path));
/**
 * REQ-083: the public menu. variant "bar" is the desktop row (groups open on hover and keyboard focus, no script);
 * variant "stack" is the phone panel (groups open as lists, hints show). Style with the --sm-* variables in site-menu.css.
 */
export function SiteMenu({ items, variant = 'bar', onNavigate, label = 'Main' }) {
    const path = usePathname();
    const link = (it, cls = 'sm__link') => (_jsxs(Link, { href: it.href, className: cls, "aria-current": here(it.href, path) ? 'page' : undefined, onClick: onNavigate, children: [it.label, variant === 'stack' && it.hint ? _jsx("span", { className: "sm__hint", children: it.hint }) : null] }));
    return (_jsx("nav", { className: `sm sm--${variant}`, "aria-label": label, children: _jsx("ul", { className: "sm__list", children: items.map((it) => it.children ? (_jsx("li", { className: `sm__item sm__group${within(it, path) ? ' is-on' : ''}`, children: variant === 'bar' ? (_jsxs(_Fragment, { children: [link(it), _jsx("ul", { className: "sm__panel", children: it.children.map((c) => _jsx("li", { children: link(c, 'sm__sub') }, c.href + c.label)) })] })) : (_jsxs("details", { open: within(it, path) || undefined, children: [_jsx("summary", { className: "sm__link", children: it.label }), _jsxs("ul", { className: "sm__panel", children: [_jsx("li", { children: link({ ...it, label: it.allLabel ?? `All ${it.label.toLowerCase()}`, hint: undefined }, 'sm__sub') }), it.children.filter((c) => c.href !== it.href).map((c) => _jsx("li", { children: link(c, 'sm__sub') }, c.href + c.label))] })] })) }, it.href + it.label)) : _jsx("li", { className: "sm__item", children: link(it) }, it.href + it.label)) }) }));
}
