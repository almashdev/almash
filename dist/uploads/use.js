'use client';
import { useEffect, useSyncExternalStore } from 'react';
/** Draws again on every change of the queue. */
export function useUploads(box) {
    useSyncExternalStore((l) => box.on(l), () => box.rev, () => 0);
    return box;
}
/** undefined: this page does not know who is signed in, so nothing changes. */
export function useUploadUser(box, user) {
    useEffect(() => { if (user !== undefined)
        void box.setUser(user); }, [box, user]);
}
