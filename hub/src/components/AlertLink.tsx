'use client';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAct } from './useAct';

/** An alert's link: opening it marks that alert seen for this person, so it stops counting on every device (REQ-112). */
export function AlertLink({ business, id, url, seen, className, children }: { business: string; id: string; url: string; seen?: boolean | null; className?: string; children: ReactNode }) {
  const router = useRouter(), { run } = useAct();
  const opened = () => { if (!seen) run('alerts.seen', { business, id }, () => { window.dispatchEvent(new Event('hub:badges')); router.refresh(); }); };
  return <a className={className} href={url} target="_blank" rel="noreferrer" onClick={opened} onAuxClick={(e) => { if (e.button === 1) opened(); }}>{children}</a>;
}
