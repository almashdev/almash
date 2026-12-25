export const ACTOR_WORDS = { owner: 'the owner', sales: 'Sales', ops: 'Operations', admin: 'an Admin' };
export const STATE_WORDS = { done: 'Done', current: 'Now', todo: 'Later', not_needed: 'Not needed' };
/** Whose turn it is, in the viewer's words: "Your turn" for the owner when it is theirs. */
export function waitsOn(actor, viewer, brand) {
    if (!actor)
        return 'Every step is done';
    if (viewer === 'owner')
        return actor === 'owner' ? 'Your turn' : `With ${brand}`;
    return actor === 'owner' ? 'Waiting on the owner' : `Waiting on ${ACTOR_WORDS[actor]}`;
}
/** The current stage's one action, in the viewer's words (the owner sees nothing to press on the team's turn). */
export function actionWords(s, viewer) {
    if (!s || s.state !== 'current')
        return null;
    if (viewer === 'owner')
        return s.owner_action;
    return s.actor === 'owner' ? `Help: ${s.staff_action}` : s.staff_action;
}
/** The call script with its {{placeholders}} filled; an unknown one stays as it was. */
export function fillScript(script, v) {
    return script.replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m);
}
/** "3 of 6 steps done" */
export const progressWords = (t) => `${t.done} of ${t.total} step${t.total === 1 ? '' : 's'} done`;
