// Pure helpers for the marketing blocks (tested in marketing.test.ts).
/** Marquee: one pass of the list in 28 s, as on the sites. */
export const MARQUEE_MS = 28000;
/** The map region for a centre and the width in km it should show (a degree of latitude is about 111 km). */
export function mapRegion(center: { lat: number; lng: number }, zoomKm: number) {
  const km = Math.min(Math.max(zoomKm, 2), 4000);
  const latitudeDelta = km / 111;
  const longitudeDelta = km / (111 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  return { latitude: center.lat, longitude: center.lng, latitudeDelta, longitudeDelta };
}

export const MARQUEE_SPEED = { slow: 1.6, normal: 1, fast: 0.6 } as const; // multiplies MARQUEE_MS
