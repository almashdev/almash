// Pull-down actions on lists (owner, Dec 7): pulling down does more than refresh. Pure logic, no React Native import,
// so it runs under node --test. The component (rn/PullActions.tsx) feeds it finger positions.

export type PullAction = { id: string; label: string; icon?: string };
export type PullConfig = {
  refreshAt: number; // px: first threshold, release refreshes
  trayAt: number; // px: pulled further, the tray opens
  holdMs: number; // hold past trayAt before the tray opens
  searchAt: number; // px: short pull that shows the search field (only if the list has search)
  hasSearch: boolean;
  actions: PullAction[];
};
export const defaultPull: Omit<PullConfig, 'actions' | 'hasSearch'> = { refreshAt: 72, trayAt: 150, holdMs: 220, searchAt: 48 };

export type PullPhase = 'idle' | 'pulling' | 'refresh' | 'tray';

/** The phase for a pull of `dy` px held for `heldPastTrayMs`. `atTop` and `modal` gate the whole gesture. */
export function pullPhase(c: PullConfig, dy: number, heldPastTrayMs: number, o: { atTop: boolean; modal: boolean }): PullPhase {
  if (!o.atTop || o.modal || dy <= 0) return 'idle';
  if (c.actions.length > 0 && dy >= c.trayAt && heldPastTrayMs >= c.holdMs) return 'tray';
  if (dy >= c.refreshAt) return 'refresh';
  return 'pulling';
}

/** What a release does: nothing, refresh, show the search field, or run the tray action under the thumb. */
export type Release = { kind: 'none' } | { kind: 'refresh' } | { kind: 'search' } | { kind: 'action'; id: string };
export function onRelease(c: PullConfig, phase: PullPhase, dy: number, x: number, width: number): Release {
  if (phase === 'tray') {
    const i = trayIndex(x, width, c.actions.length);
    const a = c.actions[i];
    return a ? { kind: 'action', id: a.id } : { kind: 'refresh' };
  }
  if (phase === 'refresh') return { kind: 'refresh' };
  if (phase === 'pulling' && c.hasSearch && dy >= c.searchAt) return { kind: 'search' };
  return { kind: 'none' };
}

/** Which of `n` equal tray slots is under horizontal position x (clamped). */
export function trayIndex(x: number, width: number, n: number): number {
  if (n <= 0 || width <= 0) return -1;
  return Math.min(n - 1, Math.max(0, Math.floor((x / width) * n)));
}

/** Rubber-band the finger distance so the list resists the longer it is pulled. */
export function resist(dy: number, max = 220): number {
  if (dy <= 0) return 0;
  return max * (1 - Math.exp(-dy / max));
}
