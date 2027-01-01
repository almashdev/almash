'use client';
import { useEffect, useState } from 'react';
import { authenticate, biometry, haptic, prefGet, prefSet } from './bridge.ts';

// Face ID or fingerprint unlock, on the profile in the store app only, one copy for every brand (REQ-078): once on, the
// app asks for it when it opens and when it comes back after 5 minutes (AppShell). Hidden in a browser and on a phone
// without Face ID, Touch ID or a fingerprint set up. Turning it on asks once, so the person knows it works. The brand
// passes its name, its unlock key, its Android prompt title and its own class names.

export interface AppUnlockCardProps {
  appName: string;
  unlockKey: string;
  /** The Android prompt's title (default "Unlock <appName>"). */
  androidTitle?: string;
  classes: { section: string; title?: string; label: string; input?: string; text: string; msg: string };
  /** Title as a block line (default: bold, then a line break). */
  titleBlock?: boolean;
}

export function AppUnlockCard({ appName, unlockKey, androidTitle, classes: c, titleBlock }: AppUnlockCardProps) {
  const [bio, setBio] = useState<{ label: string } | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const b = await biometry();
      const v = await prefGet(unlockKey);
      if (live) { setBio(b); setOn(v === '1'); }
    })();
    return () => { live = false; };
  }, [unlockKey]);
  if (!bio) return null;

  const toggle = async (next: boolean) => {
    setBusy(true); setMsg(null);
    try {
      if (next && !(await authenticate(`Use ${bio.label} to open ${appName}`, androidTitle ?? `Unlock ${appName}`))) { setMsg(`${bio.label} did not confirm. Unlock stays off.`); return; }
      await prefSet(unlockKey, next ? '1' : null);
      setOn(next); haptic(next ? 'success' : 'light');
      setMsg(next ? `On. ${appName} asks for ${bio.label} when it opens.` : 'Off.');
    } finally { setBusy(false); }
  };

  return (
    <section className={c.section} aria-labelledby="au-title" data-testid="app-unlock-card">
      <h2 id="au-title" className={c.title} style={c.title ? undefined : { marginTop: 0 }}>App lock</h2>
      <label className={c.label}>
        <input type="checkbox" role="switch" className={c.input ?? 'switch'} checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} data-testid="app-unlock-switch" />
        {titleBlock
          ? <span><span className="font-medium block">Unlock with {bio.label}</span><span className={c.text}>Asked when the app opens and after 5 minutes away. On this phone only.</span></span>
          : <span><strong>Unlock with {bio.label}</strong><br /><span className={c.text}>Asked when the app opens and after 5 minutes away. On this phone only.</span></span>}
      </label>
      {msg && <p className={c.msg} role="status">{msg}</p>}
    </section>
  );
}
