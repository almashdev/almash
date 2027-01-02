'use client';
import { useEffect, useState } from 'react';
import { STALE_EVENT, tellIfStale } from './recover.ts';

/** Once in the root layout. An error nobody caught that comes from an older release shows one line with a Refresh button;
 *  the page never reloads by itself. Colours follow the brand's tokens. */
export function StaleGuard({ text = 'The site was just updated. Refresh to continue.', button = 'Refresh' }: { text?: string; button?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onError = (e: ErrorEvent) => { tellIfStale(e.error ?? e.message); };
    const onReject = (e: PromiseRejectionEvent) => { if (tellIfStale(e.reason)) e.preventDefault(); };
    const show = () => setOpen(true);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    window.addEventListener(STALE_EVENT, show);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject); window.removeEventListener(STALE_EVENT, show); };
  }, []);
  if (!open) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 90, margin: '0 auto', maxWidth: 460, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: 12, background: '#111', color: '#fff', fontSize: 15, lineHeight: '22px', boxShadow: '0 4px 20px rgb(0 0 0 / .25)' }}>
      <span>{text}</span>
      <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 44, padding: '0 18px', border: 0, borderRadius: 8, background: '#fff', color: '#111', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{button}</button>
    </div>
  );
}
