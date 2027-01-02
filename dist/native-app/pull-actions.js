// Pull-down actions on lists (owner, Dec 7): pulling down does more than refresh. Pure logic, no React Native import,
// so it runs under node --test. The component (rn/PullActions.tsx) feeds it finger positions.
export const defaultPull = { refreshAt: 72, trayAt: 150, holdMs: 220, searchAt: 48 };
/** The phase for a pull of `dy` px held for `heldPastTrayMs`. `atTop` and `modal` gate the whole gesture. */
export function pullPhase(c, dy, heldPastTrayMs, o) {
    if (!o.atTop || o.modal || dy <= 0)
        return 'idle';
    if (c.actions.length > 0 && dy >= c.trayAt && heldPastTrayMs >= c.holdMs)
        return 'tray';
    if (dy >= c.refreshAt)
        return 'refresh';
    return 'pulling';
}
export function onRelease(c, phase, dy, x, width) {
    if (phase === 'tray') {
        const i = trayIndex(x, width, c.actions.length);
        const a = c.actions[i];
        return a ? { kind: 'action', id: a.id } : { kind: 'refresh' };
    }
    if (phase === 'refresh')
        return { kind: 'refresh' };
    if (phase === 'pulling' && c.hasSearch && dy >= c.searchAt)
        return { kind: 'search' };
    return { kind: 'none' };
}
/** Which of `n` equal tray slots is under horizontal position x (clamped). */
export function trayIndex(x, width, n) {
    if (n <= 0 || width <= 0)
        return -1;
    return Math.min(n - 1, Math.max(0, Math.floor((x / width) * n)));
}
/** Rubber-band the finger distance so the list resists the longer it is pulled. */
export function resist(dy, max = 220) {
    if (dy <= 0)
        return 0;
    return max * (1 - Math.exp(-dy / max));
}
