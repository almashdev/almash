import { clockTo, isoDay } from '../../../../packages/kit/src/time/clock.ts';
import { when } from './format.ts';

export interface PayPage { business: string; path: string; result: 'same' | 'changed' | 'unreadable' | null; causes: string[]; checked_at: string | null; good_at: string | null; again: boolean }

/** The daily check of a business's pay pages in one line (0045): "checked today at 6:10 a.m.: as expected". */
export function paymentLine(pages: PayPage[], live: boolean, now: string | number | Date = Date.now()): string {
  if (!pages.length) return 'none on the list: customers do not pay on this site';
  if (!live) return 'checked once a day from the day the site is live';
  const at = (t: string) => (isoDay(t) === isoDay(now) ? `today at ${clockTo(t)}` : when(t));
  const bad = pages.filter((p) => p.result === 'changed');
  if (bad.length) return `checked ${at(bad[0]!.checked_at!)}: ${bad.flatMap((p) => p.causes).join('; ')}`;
  const unread = pages.find((p) => p.result === 'unreadable');
  if (unread) return `could not be read ${at(unread.checked_at!)} (${unread.causes.join('; ')}), tried again every hour`;
  if (pages.some((p) => p.again)) return 'looked different, read again within minutes';
  if (pages.some((p) => !p.checked_at)) return 'not checked yet';
  // several pages: the one read longest ago speaks for all
  return `checked ${at(pages.map((p) => p.checked_at!).sort()[0]!)}: as expected`;
}
