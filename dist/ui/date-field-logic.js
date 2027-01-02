// The rules behind ./date-field.tsx (REQ-159): a day is the string YYYY-MM-DD, as the browser's date input sends it. No imports; unit tested.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const FAR_PAST = '1900-01-01';
export const FAR_FUTURE = '2100-12-31';
const at = (day) => new Date(`${day}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
/** A real day of the calendar (February 30 is not one). */
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(at(s).getTime()) && iso(at(s)) === s;
export const addDays = (day, n) => { const d = at(day); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const weekday = (day) => at(day).getUTCDay();
/** The month (YYYY-MM) that is n months on. */
export function addMonths(month, n) {
    const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
/** The same day of another month, or that month's last day (January 31 on: February 28). */
export function sameDayIn(day, month) {
    const last = addDays(`${addMonths(month, 1)}-01`, -1);
    const d = `${month}-${day.slice(8)}`;
    return d > last ? last : d;
}
export const clamp = (day, min = FAR_PAST, max = FAR_FUTURE) => (day < min ? min : day > max ? max : day);
export const allowed = (day, { min = FAR_PAST, max = FAR_FUTURE, disabled = [] }) => day >= min && day <= max && !disabled.includes(day);
/** A range may not run over a day that is off. */
export const clear = (from, to, { disabled = [] }) => !disabled.some((d) => d >= from && d <= to);
/** "Sat, Nov 7, 2026": the field when nobody is typing in it. */
export function pretty(day) {
    if (!isDay(day))
        return day;
    return `${WEEKDAYS[weekday(day)].slice(0, 3)}, ${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)} ${Number(day.slice(8))}, ${day.slice(0, 4)}`;
}
export const longDay = (day) => `${WEEKDAYS[weekday(day)]}, ${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}, ${day.slice(0, 4)}`;
/** A typed day. A phone pad has no dash, so 20261107, 2026/11/07 and 2026-11-7 all read 2026-11-07; anything else is ''. */
export function typedDay(text) {
    const t = text.trim();
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(t) ?? /^(\d{4})[-/. ](\d{1,2})[-/. ](\d{1,2})$/.exec(t);
    const day = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
    return isDay(day) ? day : '';
}
/** Why a field cannot be sent, in plain words; '' when it can. `first` is the range's first day, for the last day's field. */
export function problem(text, value, limits, first = '') {
    if (text?.trim() && !typedDay(text))
        return 'Write the date as 2026-11-07, or pick it from the calendar.';
    if (!value)
        return '';
    if (!isDay(value) || !allowed(value, limits))
        return 'That date is not available.';
    if (first && value < first)
        return 'The last day is before the first day.';
    if (first && !clear(first, value, limits))
        return 'Those days include one that is not available.';
    return '';
}
/** One tap on a day of a range. `side` is the field being chosen: 0 the first day, 1 the last. */
export function pickRange(now, side, day, limits) {
    if (side === 1 && now.from && day >= now.from) {
        if (!clear(now.from, day, limits))
            return { ...now, next: 1, refused: 'Those days include one that is not available. Pick an earlier last day.' };
        return { from: now.from, to: day, next: null };
    }
    // the last day picked before there is a first one: keep it and ask for the first
    if (side === 1 && !now.from)
        return { from: '', to: day, next: 0 };
    const keep = now.to && day <= now.to && clear(day, now.to, limits);
    return { from: day, to: keep ? now.to : '', next: keep ? null : 1 };
}
