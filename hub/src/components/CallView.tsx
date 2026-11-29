'use client';
import { useCallback, useEffect, useState } from 'react';
import type { PopupData } from '@/lib/phone/types';
import { CallPanel } from './CallPanel';

/** A call picked from the Phone page, in the same panel as the incoming-call pop-up. */
export function CallView({ id }: { id: string }) {
  const [data, setData] = useState<PopupData | null | 'missing'>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/calls/${id}`, { cache: 'no-store' });
    setData(r.ok ? ((await r.json()) as { data: PopupData }).data : 'missing');
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  if (data === null) return <p className="small muted">Loading</p>;
  if (data === 'missing') return <p className="small muted">Not found.</p>;
  return <CallPanel data={data} onChanged={load} />;
}
