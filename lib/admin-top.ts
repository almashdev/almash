// Owner Nov 28 (CarmaCars REQ-143, ported): the most used admin pages as their own buttons on the phone top bar,
// beside the menu button and Sign out. Pure: the admin layout and the unit test read it.

export interface TopLink { href: string; label: string; icon: string; exact?: boolean }

/** At most four buttons: with the menu and Sign out the bar fits a 320px phone on one row. */
export const TOP_MAX = 4;

export const ADMIN_TOP: TopLink[] = [
  { href: "/admin", label: "Overview", icon: "▦", exact: true },
  { href: "/admin/leads", label: "Leads", icon: "🎯" },
  { href: "/admin/contacts", label: "Contacts", icon: "👥" },
  { href: "/admin/fulfillment", label: "Fulfillment", icon: "📦" },
];

/** The button current on this page: the home only exactly, the others on or under their address. */
export function topCurrent(links: TopLink[], path: string): TopLink | null {
  let best: TopLink | null = null;
  for (const l of links) {
    const hit = l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`);
    if (hit && (!best || l.href.length > best.href.length)) best = l;
  }
  return best;
}

/** Keeps the brand filter when going to a page. */
export function withBrand(href: string, brand: string): string {
  return brand ? `${href}?brand=${encodeURIComponent(brand)}` : href;
}
