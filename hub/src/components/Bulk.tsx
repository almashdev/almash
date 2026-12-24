'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAct } from './useAct';
import { SNOOZE_LABEL } from '@/lib/ui/snooze';
import { chunks } from '@/lib/ui/needs';

/** The tick box of one To do in a server-drawn table. */
export function Pick({ business, id, title }: { business: string; id: string; title: string }) {
  return <label className="h-pick"><input type="checkbox" data-pick={`${business}|${id}`} /><span className="vh">Select {title}</span></label>;
}

const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[data-pick]'));

/** What to do with the ticked To dos: close, take or put off, all at once. Appears with the first tick. */
export function BulkBar({ rows }: { rows: number }) {
  const [picked, setPicked] = useState<string[]>([]);
  const { pending, msg, run } = useAct();
  const router = useRouter();
  const read = () => setPicked((was) => { const n = boxes().filter((b) => b.checked).map((b) => b.dataset.pick!); return n.join() === was.join() ? was : n; });
  useEffect(() => { document.addEventListener('change', read); return () => document.removeEventListener('change', read); }, []);
  useEffect(read, [rows]);                                             // the list changed under the ticks
  useEffect(() => { if (msg) router.refresh(); }, [msg, router]);      // some were not done: show what is left
  const clear = () => { for (const b of boxes()) b.checked = false; read(); };
  const go = (what: 'close' | 'assign' | 'snooze', wait?: string) => {
    if (what === 'close' && picked.length > 1 && !window.confirm(`Close ${picked.length} To-dos?`)) return;
    const items = picked.map((p) => { const [business, ...id] = p.split('|'); return { business, id: id.join('|') }; });
    const parts = chunks(items, 100);
    const next = () => { const part = parts.shift(); if (!part) { clear(); window.dispatchEvent(new Event('hub:badges')); router.refresh(); return; } run('todo.bulk', { items: part, do: what, for: wait }, next); };
    next();
  };
  if (!picked.length) return <>{msg && <p className="alert" role="alert">{msg}</p>}</>;
  return (
    <div className="h-bulk" role="region" aria-label="Selected To-dos" data-testid="bulk">
      <b>{picked.length} selected</b>
      <button type="button" className="btn btn--primary btn--sm" disabled={pending} title={pending ? 'Working' : undefined} onClick={() => go('close')}>Close</button>
      <button type="button" className="btn btn--sm" disabled={pending} title={pending ? 'Working' : undefined} onClick={() => go('assign')}>Take</button>
      <select className="input" aria-label="Snooze the selected To-dos" value="" disabled={pending} onChange={(e) => { if (e.target.value) go('snooze', e.target.value); }}>
        <option value="">Snooze</option>{SNOOZE_LABEL.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <button type="button" className="btn btn--ghost btn--sm" onClick={clear}>Clear</button>
      {msg && <p className="alert" role="alert">{msg}</p>}
    </div>
  );
}
