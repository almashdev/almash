// The Live map's pace, the same on the website and in the phone app: the whole map every 30 seconds, and between two of them a
// small question, "who is on the site now", every 5. A lead or an order that came in brings the whole map at once. One question
// of each kind at a time. Whatever fails, the pins stay and the state says why. No browser and no React here: tested in Node.
import { mergeNow, readLiveData, readNowData, type LiveData, type NowData } from './model.ts';

export interface LiveMapState {
  data: LiveData | null;
  /** the server's own words when it says no; the pins stay after a sign-in ran out, and go when access ended */
  refused: string | null;
  /** the last question failed */
  failed: boolean;
}
/** `query` is '', '?now=1' or '?since=...'. */
export type AskLive = (query: string) => Promise<{ status: number; body: unknown }>;
export interface FeedDeps {
  ask: AskLive;
  set: (s: LiveMapState) => void;
  initial?: unknown;
  /** whether it is time for each question; both are asked on every tick */
  dueFull: () => boolean;
  /** leave out for whole reads only */
  dueNow?: () => boolean;
}
export interface LiveFeed { tick(): void; /** back on screen, or back online: ask both now */ wake(): void; stop(): void }
const said = (body: unknown, or: string) => { const e = (body as { error?: unknown } | null)?.error; return typeof e === 'string' ? e.slice(0, 200) : or; };

export function createLiveFeed(d: FeedDeps): LiveFeed {
  let state: LiveMapState = { data: readLiveData(d.initial), refused: null, failed: false }, last: NowData | null = null, mark: string | null = null;
  // a brand whose database or route does not know the small question answers without `now`: whole reads only from then on
  let light = !!d.dueNow, gone = false, busy = false, busyNow = false, again: string | null = null;
  const set = (s: LiveMapState) => { state = s; if (!gone) d.set(s); };
  const put = async (query: string): Promise<{ status: number; body: unknown }> => { try { return await d.ask(query); } catch { return { status: 0, body: null }; } };
  const refuse = (r: { status: number; body: unknown }): boolean => {
    if (r.status !== 401 && r.status !== 403) return false;
    set({ data: r.status === 403 ? null : state.data, refused: said(r.body, 'Sign in again to see the map.'), failed: false });
    return true;
  };
  const full = async (since: string | null = null): Promise<void> => {
    if (busy) { again = since ?? again; return; }
    busy = true;
    const r = await put(since ? `?since=${encodeURIComponent(since)}` : '');
    busy = false;
    if (gone) return;
    if (!refuse(r)) {
      const data = r.status === 200 ? readLiveData(r.body) : null;
      // the server may keep a whole answer 20 seconds: what the small one said since then stays true
      set({ data: data ? (last ? mergeNow(data, last) : data) : state.data, refused: null, failed: !data });
    }
    if (again) { const s = again; again = null; return full(s); }
  };
  const now = async (): Promise<void> => {
    if (!light || busyNow || !state.data || state.refused) return;
    busyNow = true;
    const r = await put('?now=1');
    busyNow = false;
    if (gone || refuse(r)) return;
    if (r.status !== 200) { set({ ...state, failed: true }); return; }
    const n = readNowData(r.body);
    if (!n) { light = false; return; }
    const news = mark !== null && n.mark !== mark;
    mark = n.mark; last = n;
    if (state.data) set({ data: mergeNow(state.data, n), refused: null, failed: false });
    if (news) await full(n.at);
  };
  if (!state.data) void full();
  return {
    tick() { const f = d.dueFull(), n = d.dueNow?.() ?? false; if (f) void full(); if (n) void now(); },
    wake() { void full(); void now(); },
    stop() { gone = true; }
  };
}
