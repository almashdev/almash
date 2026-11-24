'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Re-reads the page every few seconds while the tab is visible (visitors and the live map stay live without a reload). */
export function LiveRefresh({ every = 30 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
