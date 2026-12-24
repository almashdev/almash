// A person's own page (REQ-114): the shapes sql/personal-page.sql.tmpl answers, and the small rules both sides share.
/** app.page_public: the live page of a handle or an own domain. */
export interface PersonalPageData { handle: string; kind: 'staff' | 'owner'; name: string; headline: string | null; bio: string | null; photo_key: string | null; items: string[]; badge: boolean; domain: string | null; updated_at: string }
/** app.page_get: the editor's view. `page` is null before the first save. */
export interface PersonalPageMine {
  on: boolean; item_limit: number | null; own_domain: boolean; badge: boolean;
  page: null | { handle: string; name: string; headline: string | null; bio: string | null; photo_key: string | null; items: string[]; status: 'draft' | 'live'; live: boolean; taken_down: boolean; taken_down_reason: string | null;
    domain: null | { name: string; token: string; verified: boolean; checked_at: string | null; live: boolean } };
}
/** One thing the page shows, looked up by the brand from the page's item ids. */
export interface PageItem { id: string; title: string; href: string; image?: string | null; note?: string | null }

export const HANDLE_RE = /^[a-z0-9](-?[a-z0-9]){2,29}$/;
export const pagePath = (handle: string): string => `/p/${handle}`;
/** A first suggestion for the address, from the name. */
export const suggestHandle = (name: string): string => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');

// ---- whose page sent the visitor: a first-party cookie set by the page's route, sent with every later form
export const PAGE_REF_COOKIE = 'ak_page';
export const pageRefCookie = (handle: string, days = 30): string => {
  if (!HANDLE_RE.test(handle)) throw new Error('Not a page address.');
  return `${PAGE_REF_COOKIE}=${handle}; Path=/; Max-Age=${Math.max(1, Math.round(days)) * 86_400}; HttpOnly; Secure; SameSite=Lax`;
};
/** The handle in a Cookie header, or null. app.page_ref(handle) says if that page is still live and whose it is. */
export function readPageRef(cookie: string | null | undefined): string | null {
  const v = (cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${PAGE_REF_COOKIE}=`))?.slice(PAGE_REF_COOKIE.length + 1) ?? '';
  return HANDLE_RE.test(v) ? v : null;
}
