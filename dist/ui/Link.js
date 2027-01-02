'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { forwardRef } from 'react';
// A link to the page you are on (a tab, a filter, a sort: only the search parameters change) does not scroll back to
// the top. A link to another page does. Pass scroll to decide by hand.
function staysOnPage(href, path) {
    const h = typeof href === 'string' ? href : href.pathname ?? '';
    return !!path && (h.startsWith('?') || h.split(/[?#]/)[0] === path);
}
const Link = forwardRef(function Link({ scroll, href, ...rest }, ref) {
    const path = usePathname();
    return _jsx(NextLink, { ref: ref, href: href, scroll: scroll ?? (staysOnPage(href, path) ? false : undefined), ...rest });
});
export default Link;
