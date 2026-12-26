'use client';
// The Live map's data on a screen (feed.ts): the whole map every 30 seconds while the page is on screen (once a minute when
// nobody has touched it for two), who is here now every 5 (15), and both at once when the page or the connection comes back.
import { useEffect, useRef, useState } from 'react';
import { poller } from '../live/poll.ts';
import { NOW_IDLE_MS, NOW_MS, REFRESH_MS } from './config.ts';
import { createLiveFeed, type LiveMapState } from './feed.ts';
import { readLiveData } from './model.ts';
export type { LiveMapState } from './feed.ts';

export async function askLiveMap(endpoint: string, query = ''): Promise<{ status: number; body: unknown }> {
  const url = query && endpoint.includes('?') ? `${endpoint}&${query.slice(1)}` : endpoint + query;
  const r = await fetch(url, { headers: { accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(query === '?now=1' ? 8000 : 15_000) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
/** `light: false` leaves out the small question (a card with counts only). */
export function useLiveMap(endpoint: string, initial?: unknown, { light = true }: { light?: boolean } = {}): LiveMapState {
  const [state, set] = useState<LiveMapState>(() => ({ data: readLiveData(initial), refused: null, failed: false }));
  const first = useRef(initial);
  useEffect(() => {
    const feed = createLiveFeed({ ask: (q) => askLiveMap(endpoint, q), set, initial: first.current, dueFull: poller(REFRESH_MS), dueNow: light ? poller(NOW_MS, NOW_IDLE_MS) : undefined });
    const t = setInterval(feed.tick, NOW_MS), back = () => { if (document.visibilityState === 'visible') feed.wake(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => { feed.stop(); clearInterval(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back); };
  }, [endpoint, light]);
  return state;
}
