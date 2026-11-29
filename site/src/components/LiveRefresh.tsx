'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Keeps a staff list current without a reload: the page data is read again every 30 seconds while the tab is visible. */
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
