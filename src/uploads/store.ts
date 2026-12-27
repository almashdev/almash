import type { Entry, Store } from './core.ts';

// The device's copy of the queue, shared by the tabs of one browser. Every row names the tab that holds it. A tab takes over
// a row only when its tab is closed, in one step with reading it, so two tabs never send the same file.
export type Row = Entry & { tab: string; at: number };
/** One table of rows; `change` reads all and writes in one transaction. */
export interface Rows {
  all(): Promise<Row[]>;
  change<T>(fn: (rows: Row[]) => { put?: Row[]; del?: string[]; out: T }): Promise<T>;
  put(r: Row): Promise<void>; del(ids: string[]): Promise<void>; wipe(): Promise<void>;
}
/** Without tab locks (an old browser) a row untouched this long is taken over; the server's key catches a double. */
export const IDLE = 2 * 60 * 1000;

export function tabStore(rows: Rows, tab: string, o: { now?: () => number; /** resolves when this tab is seen as open */ ready?: Promise<unknown>; /** the open tabs, or null when unknown */ open: () => Promise<Set<string> | null> }): Store {
  const now = o.now ?? Date.now;
  return {
    async claim(owner, oldest) {
      await o.ready;
      // rows first, then the open tabs: a tab is open before it writes, so a row's tab that is not open has closed
      const seen = new Set((await rows.all()).map((r) => r.tab));
      const open = await o.open();
      const at = now();
      const free = (r: Row) => r.tab === tab || (open ? seen.has(r.tab) && !open.has(r.tab) : r.at < at - IDLE);
      return rows.change((list) => {
        const bad = (r: Row) => r.born < oldest || (owner !== null && r.owner !== owner);
        const mine = owner === null ? [] : list.filter((r) => !bad(r) && free(r));
        return { del: list.filter(bad).map((r) => r.id), put: mine.filter((r) => r.tab !== tab).map((r) => ({ ...r, tab, at })), out: mine.map(({ tab: _t, at: _a, ...e }) => e as Entry) };
      });
    },
    async put(e) { await o.ready; await rows.put({ ...e, tab, at: now() }); },
    del: (ids) => rows.del(ids),
    wipe: () => rows.wipe()
  };
}
