// The rules of the shared cookie bar, pure so a test can hold them (REQ-096).
export type CookieMode = 'ask' | 'notice';

/** Notice mode (implied consent already recorded, closes by itself) only for a region the brand lists; an unknown place is asked first. */
export function cookieMode(region: string | null | undefined, noticeRegions: readonly string[] | undefined): CookieMode {
  if (!region || !noticeRegions?.length) return 'ask';
  const country = region.split('-')[0]!;
  return noticeRegions.some((r) => r === region || r === country) ? 'notice' : 'ask';
}

/** How long the bar stays before it leaves: a notice 3 to 6 seconds, an ask-first bar 8 seconds (then it becomes a chip). */
export function cookieSeconds(mode: CookieMode, wanted?: number): number {
  return mode === 'notice' ? Math.min(6, Math.max(3, wanted ?? 5)) : 8;
}

/** A scroll of more than 120px closes a notice. */
export const SCROLL_CLOSE_PX = 120;
