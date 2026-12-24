// Links to a business from its own data. The contract lets a business send a path ("/staff/leads/12"); on the hub's page
// that would open the hub. Everything goes to that business's own address and nowhere else (as app._biz_url does in SQL).
export function bizHref(publicUrl: string, url: unknown): string {
  const u = typeof url === 'string' ? url : '';
  if (/^\/(?![/\\])/.test(u)) return publicUrl + u;
  return u.startsWith(`${publicUrl}/`) ? u : `${publicUrl}/`;
}

/** The page to come back to after sign-in: the address that was opened, without the words of a search (they can hold a
 *  customer's name) and without the framework's own marks. */
export function backTo(path: string, query: URLSearchParams): string {
  const q = new URLSearchParams([...query].filter(([k]) => k !== 'q' && !k.startsWith('_')));
  return q.size ? `${path}?${q}` : path;
}
