'use client';
import { useState, useTransition } from 'react';
import { act } from '@/app/actions';
import { reloadIfStale } from '@/lib/client-error/recover.ts';

/** Run one portal action from a client component; the refusal, if any, as written. */
export function useAct() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (action: string, payload: Record<string, unknown>, then?: () => void) => start(async () => {
    let r: Awaited<ReturnType<typeof act>>;
    // a page of an older deploy calls an action the new build does not have: reload once (CarmaCars r46)
    try { r = await act(action, payload); } catch (e) { if (!reloadIfStale(e)) setMsg('That did not go through. Try again.'); return; }
    setMsg(r.ok ? null : r.message);
    if (r.ok) then?.();
  });
  return { pending, msg, run };
}
