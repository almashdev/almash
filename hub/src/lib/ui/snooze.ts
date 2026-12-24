// When a snoozed To do comes back: a few plain choices, mornings at 9:00 in Toronto, never more than the 7 days the
// businesses allow. No imports, so the unit test runs it directly.
export const SNOOZES = ['4h', 'tomorrow', '3d', '6d'] as const;
export type Snooze = (typeof SNOOZES)[number];
export const SNOOZE_LABEL: Array<[Snooze, string]> = [['4h', 'In 4 hours'], ['tomorrow', 'Tomorrow morning'], ['3d', 'In 3 days'], ['6d', 'In 6 days']];

const zone = 'America/Toronto';
const dayOf = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(d);
const hourOf = (d: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(d));

export function snoozeUntil(s: Snooze, now: Date): string {
  if (s === '4h') return new Date(now.getTime() + 4 * 3_600_000).toISOString();
  const days = s === 'tomorrow' ? 1 : s === '3d' ? 3 : 6;
  const day = new Date(Date.parse(`${dayOf(now)}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  // 9:00 in Toronto is 13:00 or 14:00 UTC, by the season
  const summer = new Date(`${day}T13:00:00Z`);
  return (hourOf(summer) === 9 ? summer : new Date(`${day}T14:00:00Z`)).toISOString();
}
