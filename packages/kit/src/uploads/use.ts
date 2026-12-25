'use client';
import { useEffect, useSyncExternalStore } from 'react';
import type { Outbox } from './core.ts';

/** Draws again on every change of the queue. */
export function useUploads(box: Outbox): Outbox {
  useSyncExternalStore((l) => box.on(l), () => box.rev, () => 0);
  return box;
}
/** undefined: this page does not know who is signed in, so nothing changes. */
export function useUploadUser(box: Outbox, user: string | null | undefined): void {
  useEffect(() => { if (user !== undefined) void box.setUser(user); }, [box, user]);
}
