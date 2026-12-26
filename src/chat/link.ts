/** The chat an address names (`?c=<id>`), as an alert's link does, or null. */
export function chatInAddress(search: string): string | null {
  const c = new URLSearchParams(search).get('c');
  return c && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(c) ? c.toLowerCase() : null;
}
