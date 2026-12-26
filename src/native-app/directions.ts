// "Directions" on a page of the site is one web link for every visitor. On an iPhone the app opens Apple Maps with it (REQ-112).
const MAPS = /^https:\/\/(?:www\.)?google\.[a-z.]+\/maps\/(?:dir|search)\//;
/** The phone's own maps address for a directions link, or null when it is another link. */
export function mapsLink(url: string, os: string): string | null {
  if (!MAPS.test(url)) return null;
  if (os !== 'ios') return url;
  const q = new URLSearchParams(url.slice(url.indexOf('?') + 1));
  const to = q.get('destination') ?? q.get('query');
  return to ? `https://maps.apple.com/?${url.includes('/dir/') ? 'daddr' : 'q'}=${encodeURIComponent(to)}` : url;
}
/** The one link a site gives for a place: an address, or a point on the map. */
export const directionsTo = (place: string | { lat: number; lng: number }): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(typeof place === 'string' ? place : `${place.lat},${place.lng}`)}`;
