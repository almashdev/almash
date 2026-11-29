'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

// The portal nav. Counts (the inbox's approvals and open work) come with the page and are refreshed every 30 seconds
// while the tab is visible, and at once after a decision (the "hub:badges" event), so they stay true without a reload.
export type Counts = Record<string, number>;
export function Nav({ items, counts: first = {} }: { items: Array<[string, string, string?]>; counts?: Counts }) {
  const path = usePathname();
  const [counts, setCounts] = useState<Counts>(first);
  const firstKey = JSON.stringify(first);
  useEffect(() => setCounts(JSON.parse(firstKey) as Counts), [firstKey]);
  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const r = await fetch('/api/badges', { cache: 'no-store' }); if (r.ok && !stop) setCounts(await r.json()); } catch { /* the next poll tries again */ }
    };
    const t = setInterval(load, 30_000);
    window.addEventListener('hub:badges', load);
    document.addEventListener('visibilitychange', load);
    return () => { stop = true; clearInterval(t); window.removeEventListener('hub:badges', load); document.removeEventListener('visibilitychange', load); };
  }, []);
  return (
    <nav className="h-nav" aria-label="Portal">
      {items.map(([href, text, countKey]) => {
        const n = countKey ? counts[countKey] ?? 0 : 0;
        return <Link key={href} href={href} prefetch={false} aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined}>{text}{n > 0 && <span className="h-count" aria-label={`${n} waiting`}>{n}</span>}</Link>;
      })}
    </nav>
  );
}
