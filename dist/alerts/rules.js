export function minuteOfDay(now, offsetMinutes) {
    const d = new Date(now + offsetMinutes * 60_000);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
}
export function inQuietHours(p, minute) {
    if (!p.quiet_on || p.quiet_from === p.quiet_until)
        return false;
    return p.quiet_from > p.quiet_until ? minute >= p.quiet_from || minute < p.quiet_until : minute >= p.quiet_from && minute < p.quiet_until;
}
export function routeAlert(tier, prefs, now, offsetMinutes) {
    if (tier === 'digest')
        return 'digest';
    if (tier === 'urgent')
        return 'push';
    const focus = prefs.focus_until !== null && Date.parse(prefs.focus_until) > now;
    return focus || inQuietHours(prefs, minuteOfDay(now, offsetMinutes)) ? 'hold' : 'push';
}
/** The feed: snoozed alerts leave until their time, urgent first, then newest. */
export function feed(items, filter, now) {
    const rank = (t) => (t === 'urgent' ? 0 : t === 'normal' ? 1 : 2);
    return items
        .filter((a) => !(a.snoozed_until && Date.parse(a.snoozed_until) > now))
        .filter((a) => (filter === 'unread' ? a.read_at === null : filter === 'urgent' ? a.tier === 'urgent' : true))
        .sort((a, b) => rank(a.tier) - rank(b.tier) || Date.parse(b.created_at) - Date.parse(a.created_at));
}
/** Alerts about the same thing collapse into one line ("3 new leads"): same group within the window. */
export function collapse(items) {
    const by = new Map();
    for (const a of items) {
        const k = `${a.group}|${a.read_at === null}`;
        const cur = by.get(k);
        if (cur)
            cur.count++;
        else
            by.set(k, { first: a, count: 1 });
    }
    return [...by.values()];
}
export function todoOrder(items, now) {
    const startOfDay = (t) => Math.floor(t / 86_400_000) * 86_400_000;
    const bucket = (i) => { if (!i.due)
        return 2; const d = Date.parse(i.due); return d < startOfDay(now) ? 0 : d < startOfDay(now) + 86_400_000 ? 1 : 2; };
    return items.filter((i) => !i.done && !(i.snoozedUntil && Date.parse(i.snoozedUntil) > now))
        .sort((a, b) => bucket(a) - bucket(b) || a.priority - b.priority || (a.due ?? '9').localeCompare(b.due ?? '9'));
}
