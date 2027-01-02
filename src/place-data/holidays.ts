// REQ-081 A47: Ontario public holidays worked out from the rule that sets each date (Employment Standards Act, 2000), never typed per year.
export interface Holiday { name: string; date: Date; month: number; day: number }
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
/** The nth weekday (0 = Sunday) of a month, n >= 1. */
const nth = (y: number, m: number, wd: number, n: number) => { const first = utc(y, m, 1).getUTCDay(); return utc(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7); };
/** Easter Sunday by the Meeus/Jones/Butcher method. */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month - 1, day);
}
export function ontarioHolidays(y: number): Holiday[] {
  const gf = easter(y); gf.setUTCDate(gf.getUTCDate() - 2);
  const vic = utc(y, 4, 24); vic.setUTCDate(24 - ((vic.getUTCDay() + 6) % 7)); // the Monday before May 25
  const list: Array<[string, Date]> = [
    ["New Year's Day", utc(y, 0, 1)], ['Family Day', nth(y, 1, 1, 3)], ['Good Friday', gf], ['Victoria Day', vic], ['Canada Day', utc(y, 6, 1)],
    ['Labour Day', nth(y, 8, 1, 1)], ['Thanksgiving', nth(y, 9, 1, 2)], ['Christmas Day', utc(y, 11, 25)], ['Boxing Day', utc(y, 11, 26)]
  ];
  return list.map(([name, date]) => ({ name, date, month: date.getUTCMonth(), day: date.getUTCDate() })).sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Heritage months and cultural days from Canadian Heritage's list of important commemorative days (fixed dates and months only). */
export const OBSERVANCES: ReadonlyArray<readonly [string, string]> = [
  ["January", "Tamil Heritage Month"],
  ["February", "Black History Month"],
  ["March", "Irish Heritage Month"],
  ["March 21", "International Day for the Elimination of Racial Discrimination"],
  ["April", "Sikh Heritage Month"],
  ["May", "Asian Heritage Month"],
  ["May", "Canadian Jewish Heritage Month"],
  ["May", "Polish Heritage Month"],
  ["June", "National Indigenous History Month"],
  ["June", "Italian Heritage Month"],
  ["June", "Filipino Heritage Month"],
  ["June", "Portuguese Heritage Month"],
  ["June 21", "National Indigenous Peoples Day"],
  ["June 27", "Canadian Multiculturalism Day"],
  ["August 1", "Emancipation Day"],
  ["August 15", "National Acadian Day"],
  ["September 30", "National Day for Truth and Reconciliation"],
  ["October", "German Heritage Month"],
  ["October", "Canadian Islamic History Month"],
  ["October", "Latin American Heritage Month"],
  ["November", "Hindu Heritage Month"],
  ["November", "Lebanese Heritage Month"],
  ["November 11", "Remembrance Day"]
];
