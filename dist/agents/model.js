export const STATUS_WORDS = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };
/** One line on where an agent stands: the first thing that is missing, in the order an Admin fixes it. */
export function agentState(r) {
    if (!r.has_key)
        return 'Off: its key is not made yet';
    if (!r.academy.trained)
        return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
    return r.enabled ? 'On' : 'Off: ready to switch on';
}
const words = (k) => { const s = k.replace(/_/g, ' ').trim().replace(/\btodo\b/gi, 'to do'); return s.charAt(0).toUpperCase() + s.slice(1); };
/** What an agent's tool did, in words: "Lead status", "To do close". */
export const toolWords = (tool) => words(tool);
function shown(v, when) {
    if (v === null || v === undefined || v === '')
        return 'empty';
    if (typeof v === 'boolean')
        return v ? 'yes' : 'no';
    if (typeof v === 'object')
        return 'changed';
    const s = String(v);
    if (/^\d{4}-\d{2}-\d{2}T/.test(s))
        return when(s);
    const w = /^[a-z]+(_[a-z]+)+$/.test(s) ? s.replace(/_/g, ' ') : s;
    return w.length > 160 ? `${w.slice(0, 160)}...` : w;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Each field that changed in one line, "Status: new to lost". An id says only that it changed. */
export function changeLines(c, when) {
    const b = c.before ?? {}, a = c.after ?? {};
    return Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [b[k], a[k]].some((v) => typeof v === 'string' && UUID.test(v)) ? `${words(k.replace(/_id$/, ''))}: changed` : `${words(k)}: ${shown(b[k], when)} to ${shown(a[k], when)}`);
}
/** The moment, short, in the business's time zone. */
export const day = (at, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
/** What each agent changed, newest first. Empty for staff, and in a brand without sql/agent-undo.sql.tmpl. */
export function changeRows(d, timeZone = 'America/Toronto') {
    const when = (iso) => day(iso, timeZone);
    return (d.did ?? []).map((c) => ({
        id: c.id, meta: `${d.roles.find((r) => r.role === c.role)?.label ?? c.role}, ${when(c.at)}, ${c.number}`, what: toolWords(c.tool), label: c.label && UUID.test(c.label) ? null : c.label, path: c.path, lines: changeLines(c, when), undo: !c.undone && !c.why,
        end: c.undone ? `Undone${c.undone.by ? ` by ${c.undone.by}` : ''}, ${when(c.undone.at)}` : c.why ? `No undo: ${c.why.charAt(0).toLowerCase()}${c.why.slice(1)}.` : null
    }));
}
const ACTIONS = new Set(['ask', 'cancel', 'retry', 'switch', 'note', 'undo', 'answer', 'person_only', 'agents_again', 'forget']);
/** The panel's form as the arguments of app.agent_desk_do(staff, action, p). Null for anything the panel does not send. */
export function deskAction(fd) {
    const s = (k, max) => String(fd.get(k) ?? '').trim().slice(0, max);
    const action = s('action', 20);
    if (!ACTIONS.has(action))
        return null;
    if (['cancel', 'retry', 'undo', 'person_only', 'agents_again', 'forget'].includes(action))
        return { action, p: { id: s('id', 40) } };
    if (action === 'answer')
        return { action, p: { id: s('id', 40), note: s('note', 1000) } };
    const role = s('role', 40);
    if (action === 'switch')
        return { action, p: { role, on: s('on', 5) === 'true' } };
    if (action === 'note')
        return { action, p: { role, note: s('note', 2000) } };
    return { action, p: { role, title: s('title', 200), detail: s('detail', 4000) } };
}
