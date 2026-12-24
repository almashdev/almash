'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// never under somebody's hands: not with a pop-up open, while typing, or with rows ticked
const busy = () => !!document.querySelector('dialog[open], main input[type=checkbox]:checked') || !!document.activeElement?.closest('main :is(input, textarea, select)');

/** Re-reads the page every few seconds while the tab is visible, so a list stays live without a reload. */
export function LiveRefresh({ every = 30 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine && !busy()) router.refresh(); }, every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
