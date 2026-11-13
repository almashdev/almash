'use client';
import { useCallback, useEffect, useState } from 'react';
import { CallPanel, type Popup } from './CallPanel';

/** A call picked from the Phone page, in the same panel as the incoming-call pop-up. */
export function CallView({ id }: { id: string }) {
  const [data, setData] = useState<Popup | null | 'missing'>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/calls/${id}`, { cache: 'no-store' });
    setData(r.ok ? ((await r.json()) as { data: Popup }).data : 'missing');
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  if (data === null) return <p className="small muted">Loading</p>;
  if (data === 'missing') return <p className="small muted">Not found.</p>;
  return <CallPanel data={data} onChanged={load} />;
}
