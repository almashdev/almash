export const TITLE = { min: 20, max: 60 };
export const DESCRIPTION = { min: 70, max: 160 };
/** An absolute address for a path or URL on this site. */
export const abs = (c, p) => (/^https?:\/\//.test(p) ? p : c.origin.replace(/\/$/, '') + (p === '/' ? '' : p.startsWith('/') ? p : `/${p}`));
/** The canonical path: no query string, no fragment, no trailing slash (except the root), lower case path. */
export function canonicalPath(p) {
    const path = p.split(/[?#]/)[0] || '/';
    const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
    return clean.toLowerCase();
}
