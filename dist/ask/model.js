// A question an agent asks a person, as the website and the phone app read it (app.ask_read, sql/ask.sql.tmpl). No import of a business: both draw from this one model.
import { weekdayClockTo } from "../time/clock.js";
export const NO_ASK = { on: false, questions: [] };
/** A tap already on its way to the page below, or a second tap on the last answer, answers nothing. */
export const ASK_GUARD_MS = 700;
/** Signed out: how often it tries again by itself. Coming back to the page, or news, tries at once. */
export const ASK_OUT_MS = 60_000;
/** May it read now? `out`: when the server last said "sign in" (0: it did not). `woke`: the person came back to the page, or something changed. */
export const askReads = (out, now, woke) => !out || woke || now - out >= ASK_OUT_MS;
/** How often a screen looks whether the person became free. */
export const ASK_LOOK_MS = 1500;
const hours = (m) => (m % 60 === 0 ? `${m / 60} ${m === 60 ? 'hour' : 'hours'}` : `${m} minutes`);
/** The choices of "ask me again": what goes to the server, and the words. */
export function laterChoices(l) {
    const m = /^(\d\d):(\d\d)$/.exec(l.morning ?? '08:00'), h = Number(m?.[1] ?? 8), min = m?.[2] ?? '00';
    return [...(l.later ?? [30, 120]).map((x) => ({ in: String(x), label: `In ${hours(x)}` })), { in: 'morning', label: `At ${h % 12 || 12}${min === '00' ? '' : `:${min}`} ${h < 12 ? 'am' : 'pm'}` }];
}
export const askHead = (q) => `${q.agent_name || 'An agent'} needs your answer`;
export const neededBy = (q) => (q.needed_by ? `Needed by ${weekdayClockTo(q.needed_by)}` : null);
/** The question an address names: /admin/ask?q=<id>. */
export function askInAddress(search) {
    const v = new URLSearchParams(search.includes('?') ? search.slice(search.indexOf('?')) : search).get('q');
    return v && /^[0-9a-f-]{36}$/i.test(v) ? v.toLowerCase() : null;
}
/** The page of the questions itself: nothing opens over it. */
export const isAskPage = (path) => /\/ask\/?([?#].*)?$/.test(path);
export function askView(list, now, s) {
    const due = list.filter((q) => q.opens !== false && q.status !== 'answered' && q.status !== 'ended' && (!q.off_until || Date.parse(q.off_until) <= now));
    const ready = due.filter((q) => !s.aside.includes(q.id));
    const q = ready.find((x) => x.id === s.shown) ?? ready[0] ?? due[0] ?? null;
    if (!q || s.onPage || s.busy === 'hold')
        return { mode: 'none', q: null, more: 0 };
    return { mode: s.busy || !ready.length ? 'bar' : 'full', q, more: due.length - 1 };
}
/** What became of the question that was on screen, in one line. Null: it is still open for this person. */
export function askOutcome(list, id, now) {
    const q = list.find((x) => x.id === id);
    if (!q)
        return 'This question is no longer needed.';
    if (q.status === 'answered')
        return q.mine ? (q.own ? 'It is on your To do list now.' : 'Sent. The agent gets on with it now.') : `${q.answered_by || 'Somebody else'} answered this first${q.answer_text ? `: ${q.answer_text}` : '.'}`;
    if (q.status === 'ended')
        return q.ended_why ? `No answer is needed any more: ${q.ended_why.charAt(0).toLowerCase()}${q.ended_why.slice(1)}.` : 'This question is no longer needed.';
    if (q.off_until && Date.parse(q.off_until) > now)
        return 'Put off for you. The others can still answer.';
    return null;
}
/** The words of the count line for an Admin. */
export const countWords = (c) => `The agents asked ${c.today === 1 ? 'one question' : `${c.today} questions`} today${c.open ? `, ${c.open} still ${c.open === 1 ? 'waits' : 'wait'}` : ''}.`;
