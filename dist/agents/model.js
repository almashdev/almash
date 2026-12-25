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
const ACTIONS = new Set(['ask', 'cancel', 'retry', 'switch', 'note']);
/** The panel's form as the arguments of app.agent_desk_do(staff, action, p). Null for anything the panel does not send. */
export function deskAction(fd) {
    const s = (k, max) => String(fd.get(k) ?? '').trim().slice(0, max);
    const action = s('action', 20);
    if (!ACTIONS.has(action))
        return null;
    if (action === 'cancel' || action === 'retry')
        return { action, p: { id: s('id', 40) } };
    const role = s('role', 40);
    if (action === 'switch')
        return { action, p: { role, on: s('on', 5) === 'true' } };
    if (action === 'note')
        return { action, p: { role, note: s('note', 2000) } };
    return { action, p: { role, title: s('title', 200), detail: s('detail', 4000) } };
}
