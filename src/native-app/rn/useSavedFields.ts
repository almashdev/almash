import { useEffect, useRef } from 'react';
import { followSaved } from '../fields-saved';

/** An app form that shows saved values: when they change (this form went through, or someone else saved), each field nobody typed in shows the new one. Without it a second save puts the old value back. */
export function useSavedFields<T extends Record<string, unknown>>(saved: T, set: (next: (typed: T) => T) => void) {
  const now = JSON.stringify(saved), last = useRef(now);
  useEffect(() => {
    if (last.current === now) return;
    const was = JSON.parse(last.current) as T; last.current = now;
    set((typed) => followSaved(was, JSON.parse(now) as T, typed));
  }, [now, set]);
}
