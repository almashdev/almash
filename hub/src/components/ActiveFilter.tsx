'use client';
import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/** On a phone the filter rows scroll sideways: after a choice, the chosen one is brought into view. */
export function ActiveFilter() {
  const path = usePathname(), q = useSearchParams().toString();
  useEffect(() => {
    for (const row of document.querySelectorAll<HTMLElement>('.h-filters, .h-tabs')) {
      const on = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (on && row.scrollWidth > row.clientWidth) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2;
    }
  }, [path, q]);
  return null;
}
