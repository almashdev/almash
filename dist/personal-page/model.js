export const HANDLE_RE = /^[a-z0-9](-?[a-z0-9]){2,29}$/;
export const pagePath = (handle) => `/p/${handle}`;
/** A first suggestion for the address, from the name. */
export const suggestHandle = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
// ---- whose page sent the visitor: a first-party cookie set by the page's route, sent with every later form
export const PAGE_REF_COOKIE = 'ak_page';
export const pageRefCookie = (handle, days = 30) => {
    if (!HANDLE_RE.test(handle))
        throw new Error('Not a page address.');
    return `${PAGE_REF_COOKIE}=${handle}; Path=/; Max-Age=${Math.max(1, Math.round(days)) * 86_400}; HttpOnly; Secure; SameSite=Lax`;
};
/** The handle in a Cookie header, or null. app.page_ref(handle) says if that page is still live and whose it is. */
export function readPageRef(cookie) {
    const v = (cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${PAGE_REF_COOKIE}=`))?.slice(PAGE_REF_COOKIE.length + 1) ?? '';
    return HANDLE_RE.test(v) ? v : null;
}
