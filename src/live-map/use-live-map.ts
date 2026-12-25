'use client';
// The Live map's data on a screen: asks the brand's route every 30 seconds while the page is on screen (once a minute when
// nobody has touched it for two), one question at a time, and keeps the last answer when a question fails.
import { useEffect, useRef, useState } from 'react';
import { poller } from '../live/poll.ts';
import { REFRESH_MS } from './config.ts';
import { readLiveData, type LiveData } from './model.ts';

export interface LiveMapState { data: LiveData | null; /** the server's own words when it says no */ refused: string | null; /** the last question failed */ failed: boolean }
export async function askLiveMap(endpoint: string): Promise<LiveMapState> {
  try {
    const r = await fetch(endpoint, { headers: { accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(15_000) });
    if (r.status === 401 || r.status === 403) {
      const j = (await r.json().catch(() => null)) as { error?: unknown } | null;
      return { data: null, refused: typeof j?.error === 'string' ? j.error.slice(0, 200) : 'Sign in again to see the map.', failed: false };
    }
    const data = r.ok ? readLiveData(await r.json()) : null;
    return { data, refused: null, failed: !data };
  } catch { return { data: null, refused: null, failed: true }; }
}
export function useLiveMap(endpoint: string, initial?: unknown): LiveMapState {
  const [state, set] = useState<LiveMapState>(() => ({ data: readLiveData(initial), refused: null, failed: false }));
  const had = useRef(!!state.data);
  useEffect(() => {
    let gone = false, busy = false, stop = false;
    const due = poller(REFRESH_MS);
    const ask = async () => {
      if (busy || stop) return;
      busy = true;
      const n = await askLiveMap(endpoint);
      busy = false;
      if (gone) return;
      if (n.refused) stop = true;
      set((o) => (n.refused ? n : { data: n.data ?? o.data, refused: null, failed: n.failed }));
    };
    if (!had.current) void ask();
    const t = setInterval(() => { if (due()) void ask(); }, 5000);
    const back = () => { if (document.visibilityState === 'visible') void ask(); };
    document.addEventListener('visibilitychange', back);
    return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [endpoint]);
  return state;
}
