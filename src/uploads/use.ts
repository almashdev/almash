'use client';
import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { Outbox } from './core.ts';

/** Draws again on every change of the queue. */
export function useUploads(box: Outbox): Outbox {
  useSyncExternalStore((l) => box.on(l), () => box.rev, () => 0);
  return box;
}
/** undefined: this page does not know who is signed in, so nothing changes. */
export function useUploadUser(box: Outbox, user: string | null | undefined): void {
  // before the first tap can land: a photo picked right as the page opens has its owner
  useLayoutEffect(() => { if (user !== undefined) void box.setUser(user); }, [box, user]);
}
const never = () => () => undefined;
/** False while the server's page is taken over, so the first draw is the same as the server's (an empty queue), then true. */
export function useDrawn(): boolean { return useSyncExternalStore(never, () => true, () => false); }
