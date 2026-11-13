'use client';
import { useCallback, useEffect, useState } from 'react';
import { CallPanel, type Popup } from './CallPanel';

// The incoming-call pop-up (top priority surface): polls the shared line every 3 seconds while the tab is visible, and
// opens on a ringing call with the caller, the brand to answer as, that brand's script, history and a note box.
export function CallPopup() {
  const [ringing, setRinging] = useState<Array<{ id: string; other_e164: string }>>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [data, setData] = useState<Popup | null>(null);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/calls/live', { cache: 'no-store' });
        if (r.ok && !stop) setRinging(((await r.json()) as { data: Array<{ id: string; other_e164: string }> }).data);
      } catch { /* offline: try again next tick */ }
    };
    void tick();
    const t = setInterval(tick, 3000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  useEffect(() => {
    if (open) return;
    const next = ringing.find((c) => !dismissed.has(c.id));
    if (next) setOpen(next.id);
  }, [ringing, open, dismissed]);

  const load = useCallback(async (id: string) => {
    const r = await fetch(`/api/calls/${id}`, { cache: 'no-store' });
    setData(r.ok ? ((await r.json()) as { data: Popup }).data : null);
  }, []);
  useEffect(() => { if (open) void load(open); else setData(null); }, [open, load]);

  if (!open || !data) return null;
  return (
    <aside className="h-call" role="dialog" aria-label="Incoming call" aria-live="assertive" data-testid="call-popup">
      <CallPanel data={data} onChanged={() => load(open)} onClose={() => { setDismissed((d) => new Set(d).add(open)); setOpen(null); }} />
    </aside>
  );
}
