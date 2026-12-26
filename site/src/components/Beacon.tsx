'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { visitPage } from '@kit/live-map/visits.ts';

// The first-party beacon: one small POST per page view to /api/t. No cookies, no third-party script. The ids are random
// and live in this browser's storage; the server stores a salted hash of the address, never the address.
const id = (store: Storage | null, key: string): string => {
  try { const v = store?.getItem(key); if (v) return v; const n = crypto.randomUUID(); store?.setItem(key, n); return n; } catch { return crypto.randomUUID(); }
};
export function Beacon() {
  const path = usePathname();
  useEffect(() => {
    if (navigator.webdriver || navigator.doNotTrack === '1') return;
    visitPage();   // and a sign of life while the page stays open, for "on the site now"
    const q = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
    const body = JSON.stringify({ sid: id(window.sessionStorage, 'al_sid'), vid: id(window.localStorage, 'al_vid'), consent: 'essential', ref: document.referrer ? new URL(document.referrer).host : undefined,
      landing: path, utm, events: [{ k: 'page_view', path }] });
    if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) void fetch('/api/t', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => undefined);
  }, [path]);
  return null;
}
