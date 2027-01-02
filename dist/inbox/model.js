// One inbox for staff (REQ-150): the shapes sql/inbox.sql.tmpl answers with and the small rules of the screens. Pure.
import { dayClockTo } from "../time/clock.js";
import { waitWords } from "../ui/wait-words.js";
export const CHANNEL_WORD = { chat: 'Chat', email: 'Email', text: 'Text', form: 'Form', call: 'Call' };
export const INBOX_TABS = [['waiting', 'Waiting'], ['mine', 'Mine'], ['link', 'To link'], ['all', 'All'], ['aside', 'Set aside']];
export const INBOX_EMPTY = { waiting: 'Everyone has an answer.', mine: 'Nothing is yours right now.', link: 'Nothing to link.', all: 'No conversations yet.', aside: 'Nothing was set aside.' };
export const HISTORY_KINDS = [['', 'All'], ['message', 'Messages'], ['work', 'Work'], ['update', 'Updates'], ['site', 'Site visits']];
/** "5 min", "3 h", "2 days": how long somebody waits. */
export const waitFor = (since, now = Date.now()) => (since ? waitWords(Math.max(0, Math.floor((now - Date.parse(since)) / 60_000))) : '');
/** The words of an update: the business's own for its code, else the code in plain words. */
export const updateTitle = (code, titles) => {
    const w = (code && titles?.[code]) || (code || 'Update').replace(/_/g, ' ');
    return w[0].toUpperCase() + w.slice(1);
};
export const at = (t) => (t ? dayClockTo(t) : '');
/** The way to answer first: the way their newest message came in, when it can be answered that way. */
export function wayFirst(t) {
    for (let i = t.lines.length - 1; i >= 0; i--) {
        const l = t.lines[i];
        if (l.sent || l.note)
            continue;
        const by = l.channel === 'form' ? 'email' : l.channel === 'call' ? 'text' : l.channel, w = t.ways.find((x) => x.channel === by);
        return w ?? t.ways[0] ?? null;
    }
    return t.ways[0] ?? null;
}
/** The way the answer goes: what was there when they started to write (`held`), so a message that comes in meanwhile never changes the address
 *  under it. With nothing written, the way they picked, or the first. */
export const wayNow = (ways, by, held) => held ?? ways.find((w) => w.channel === by) ?? ways[0];
/** The newest message on the screen: "No answer needed" is about that one and the ones before it, never about one nobody saw. */
export const newestShown = (lines) => lines[lines.length - 1]?.at;
/** The subject of an answer: theirs with one "Re:", or the words the business starts with. */
export function answerSubject(lines, start = '') {
    for (let i = lines.length - 1; i >= 0; i--) {
        const s = lines[i].subject?.trim();
        if (lines[i].channel === 'email' && s)
            return `Re: ${s.replace(/^(\s*(re|aw|fwd?|tr)\s*:)+\s*/i, '')}`.slice(0, 200);
    }
    return start;
}
/** The conversation named in the page address (?c=), when it looks like one. */
export function inboxInAddress(search) {
    const c = new URLSearchParams(search).get('c') ?? '';
    return /^[\w:-]{1,120}$/.test(c) ? c : null;
}
/** A message that is still on its way is no problem: only one that did not arrive is red. */
export const goesOut = (state) => state === 'On its way' || undefined;
