'use client';
import { useState, useTransition } from 'react';
import { act } from '@/app/actions';

/** Run one portal action from a client component; the refusal, if any, as written. */
export function useAct() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (action: string, payload: Record<string, unknown>, then?: () => void) => start(async () => {
    const r = await act(action, payload);
    setMsg(r.ok ? null : r.message);
    if (r.ok) then?.();
  });
  return { pending, msg, run };
}
