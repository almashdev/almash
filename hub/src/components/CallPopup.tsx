'use client';
import { useCallback, useEffect, useState } from 'react';
import { CALLER_POLL_MS, pruneDismissed } from '../../../packages/kit/src/comms/calls.ts';
import { useLayerDrag } from '../../../packages/kit/src/ui/useLayerDrag.ts';
import type { PopupData } from '@/lib/phone/types';
import { CallPanel } from './CallPanel';

// The call pop-up on every portal page: calls ring everyone, so it opens for every staff member on a ringing
// call, and for the caller on a call they placed here (0055) (and stays for a call they answered in the browser), polling at the kit's pace while the tab is visible. A call
// closed here stays closed on the next page for two hours (this browser only; CarmaCars r43).
const KEEP = 'almash.hub.calls.closed';
const readClosed = (): Record<string, number> => { try { return pruneDismissed(JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, number>, Date.now()); } catch { return {}; } };
export function CallPopup() {
  const [ringing, setRinging] = useState<Array<{ id: string }>>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  useEffect(() => { setDismissed(new Set(Object.keys(readClosed()))); }, []);
  const close = (id: string) => {
    setDismissed((d) => new Set(d).add(id));
    try { localStorage.setItem(KEEP, JSON.stringify({ ...readClosed(), [id]: Date.now() })); } catch { /* private window: this page only */ }
  };
  const { ref, style, handle } = useLayerDrag('call-panel'); // drag it by its header when it covers something
  const [data, setData] = useState<PopupData | null>(null);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/calls/live', { cache: 'no-store' });
        if (r.ok && !stop) setRinging(((await r.json()) as { data: Array<{ id: string }> }).data);
      } catch { /* offline: next tick */ }
    };
    void tick();
    const t = setInterval(tick, CALLER_POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, []);
  useEffect(() => {
    if (open) return;
    const next = ringing.find((c) => !dismissed.has(c.id));
    if (next) setOpen(next.id);
  }, [ringing, open, dismissed]);
  const load = useCallback(async (id: string) => {
    const r = await fetch(`/api/calls/${id}`, { cache: 'no-store' });
    setData(r.ok ? ((await r.json()) as { data: PopupData }).data : null);
  }, []);
  useEffect(() => { if (open) void load(open); else setData(null); }, [open, load]);

  if (!open || !data) return null;
  return (
    <aside className="h-call" role="dialog" aria-label={data.outgoing ? 'Outgoing call' : 'Incoming call'} aria-live="assertive" data-testid="call-popup" ref={ref} style={style}>
      <CallPanel data={data} handle={handle} onChanged={() => load(open)} onClose={() => { close(open); setOpen(null); }} />
    </aside>
  );
}
