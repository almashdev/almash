const ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;
/** A note list a brand can trust: every release id unique and well formed, a date, a summary and at least one item, no long dashes. */
export function checkNotes(notes) {
    const out = [];
    const seen = new Set();
    for (const n of notes) {
        if (!ID.test(n.release))
            out.push(`${n.release}: the release id must be lower case letters, digits, - or _`);
        if (seen.has(n.release))
            out.push(`${n.release}: listed twice`);
        seen.add(n.release);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date))
            out.push(`${n.release}: the date must be YYYY-MM-DD`);
        if (!n.summary.trim())
            out.push(`${n.release}: no summary`);
        if (n.items.length === 0 || n.items.some((i) => !i.trim()))
            out.push(`${n.release}: needs at least one non-empty item`);
        if ([n.summary, ...n.items].some((t) => /[\u2013\u2014]/.test(t)))
            out.push(`${n.release}: no long dashes in the words`);
    }
    return out;
}
/** What one person still has to see. `latest` is the newest unseen note, or the newest note when all are seen; `older` holds the
 *  other unseen notes, newest first. A note that arrives late with an older date is shown too. Spread `latest` into the pop-up. */
export function pickRelease(notes, seen) {
    const sorted = [...notes].sort((a, b) => (a.date === b.date ? (a.release < b.release ? 1 : -1) : a.date < b.date ? 1 : -1));
    const [first, ...older] = sorted.filter((n) => !seen.includes(n.release));
    if (first)
        return { latest: older.length ? { ...first, older } : first, autoOpen: true };
    return sorted[0] ? { latest: sorted[0], autoOpen: false } : null;
}
/** Whether a scrolling box shows its end. Content that fits is at its end; a box with no height yet (not drawn) is not. The slack covers zoom rounding. */
export function atEnd(b) {
    return b.clientHeight > 0 && b.scrollHeight - b.clientHeight - b.scrollTop <= 4;
}
/** Saves the dismissed notes: in one call when the brand can take them all, else one call each. A failed save shows the note again. */
export function markSeen(releases, one, all) {
    const save = (call) => void new Promise((done) => done(call())).catch(() => undefined);
    if (all)
        save(() => all(releases));
    else
        for (const r of releases)
            save(() => one(r));
}
// pages where something is under way: an offer, a checkout, a signature, a payment, an ID check, a handover, a form to finish
const BUSY = /(^|\/)(offer|checkout|book|sign|sign-now|pay|quote|verify|licen[cs]e|extend|handover|check-in|check-out|kiosk|onboarding|interview)(\/|$)|\/(offers|quotes|check-ins|agreements|handovers|interviews|meetings)\/[^/]+/;
/** The pop-up does not open by itself here (REQ-112): it waits for the next page. `more`: the business's own page addresses ('/staff/jobs/' covers what is under it). */
export function mustWait(path, more = []) {
    const p = path.split(/[?#]/)[0];
    return BUSY.test(p) || more.some((m) => p === m || p.startsWith(m.endsWith('/') ? m : `${m}/`));
}
export function prettyDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m)
        return iso;
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}
