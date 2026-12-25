export const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']];
/** The range from the query string; anything else is 30 days (the database does the same). */
export const rangeOf = (v) => (RANGES.some(([r]) => r === v) ? v : '30');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A bar's label from its start ("2026-12-03T14:00"): "2 pm" by the hour, "Dec 3" by the day, "Dec 2026" by the month. */
export function bucketLabel(at, unit) {
    const [date = '', time = '00:00'] = at.split('T'), [y = '', m = '1', d = '1'] = date.split('-'), mon = MONTHS[Number(m) - 1] ?? m;
    if (unit === 'month')
        return `${mon} ${y}`;
    if (unit === 'day')
        return `${mon} ${Number(d)}`;
    const h = Number(time.slice(0, 2));
    return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
}
/** A share as "12%"; "0%" when there is nothing to divide by. */
export const share = (n, of) => `${of > 0 ? Math.round((n * 100) / of) : 0}%`;
/** The top of the chart: the next round number at or over the largest value, never under 4, so the grid lines are whole. */
export function niceMax(n) {
    if (n <= 4)
        return 4;
    const p = 10 ** Math.floor(Math.log10(n));
    return [1, 2, 4, 5, 8, 10].map((k) => k * p).find((v) => v >= n && v % 4 === 0) ?? 20 * p;
}
/** A game's name from its key when the brand names none: "memory_match" is "Memory match". */
export const gameName = (key) => { const w = (key ?? '').replace(/[_-]+/g, ' ').trim(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Game'; };
