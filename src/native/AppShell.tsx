'use client';
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { authenticate, biometry, call, haptic, listen, platform, prefGet, prefSet } from './bridge.ts';
import { cameraOptions, cancelled, factsOf, photoFile, photoModeFor } from './camera.ts';
import { lockDue, UNLOCK_AFTER_MS } from './shell.ts';

// The store app's layer over a brand's site, one copy for every brand (REQ-078). The brand loads it only inside its app
// (its AppShellMount) with its own name, mark, button styles and actions, and imports its own app-shell.css:
//   - the splash screen goes once the first page has painted, and the status bar style is set;
//   - deep links (universal links and app links from emails and texts) and a tapped alert open their page here;
//   - a tap on a photo field opens the phone's camera (camera.ts), with a short haptic when the photo is in;
//   - Face ID or fingerprint unlock, when the person turned it on (AppUnlockCard): asked when the app opens and when it
//     comes back after 5 minutes; the screen is veiled in the app switcher;
//   - a bar when the phone loses its connection (a page that cannot load shows the app's own offline screen);
//   - an alert that arrives while the app is open shows as a banner here (Android shows none by itself in front).

type Toast = { title: string; body: string; url: string | null };
type Btn = Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & { 'data-bm'?: string };

export interface AppShellProps {
  /** The brand's name as people see it: "Ajar is locked", "Unlock Ajar". */
  appName: string;
  /** The Android prompt's title (default "Unlock <appName>"). */
  androidTitle?: string;
  /** The brand's mark on the lock screen. */
  mark: ReactNode;
  /** The phone's own setting key for unlock ('1' when on). */
  unlockKey: string;
  /** Where a link that opened the app goes inside it (nativeShell's appPathOf). */
  appPathOf: (raw: string | null | undefined) => string | null;
  /** A new push token from the phone: the brand registers it with its server. */
  onPushToken: (token: string, platform: 'ios' | 'android') => void;
  /** Runs once when the shell starts (for example: ask for alerts once signed in). */
  onStart?: () => void;
  /** Sign out from the lock screen: a server action, or the URL of a POST sign-out route. */
  signOut: (() => Promise<void>) | string;
  /** The brand's button styles: the toast's Open and Close, and the lock screen's Unlock. */
  buttons: { open: Btn; close: Btn; unlock: Btn };
}

function go(path: string) {
  if (path === location.pathname + location.search + location.hash) return;
  // a full navigation: sign-in links must reach the server
  location.assign(path);
}

export default function AppShell(p: AppShellProps) {
  const router = useRouter();
  const [lock, setLock] = useState<'off' | 'veil' | 'ask'>('off');
  const [label, setLabel] = useState('Face ID');
  const [offline, setOffline] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const awayAt = useRef<number | null>(null);
  const enabled = useRef(false);
  const unlockBtn = useRef<HTMLButtonElement | null>(null);
  const props = useRef(p);
  props.current = p;
  const { appName, unlockKey } = p;

  const unlock = useCallback(async () => {
    const ok = await authenticate(`Unlock ${appName}`, props.current.androidTitle ?? `Unlock ${appName}`);
    if (ok) { setLock('off'); haptic('success'); } else setLock('ask');
  }, [appName]);

  // ---- once: splash, status bar, unlock, links, alerts, connection
  useEffect(() => {
    const stops: Array<() => void> = [];
    const pathOf = (raw: string | null | undefined) => props.current.appPathOf(raw);
    void call('SplashScreen', 'hide', { fadeOutDuration: 200 }).catch(() => undefined);
    void call('StatusBar', 'setStyle', { style: 'DARK' }).catch(() => undefined);

    (async () => {
      enabled.current = (await prefGet(unlockKey)) === '1';
      if (!enabled.current) return;
      const b = await biometry();
      if (!b) { enabled.current = false; return; }
      setLabel(b.label);
      setLock('ask');
      void unlock();
    })();

    stops.push(listen<{ url?: string }>('App', 'appUrlOpen', (e) => { const x = pathOf(e?.url); if (x) go(x); }));
    stops.push(listen<{ isActive?: boolean }>('App', 'appStateChange', (e) => {
      if (!enabled.current) return;
      if (!e?.isActive) { awayAt.current = Date.now(); setLock((l) => (l === 'off' ? 'veil' : l)); return; }
      if (lockDue(awayAt.current, Date.now(), UNLOCK_AFTER_MS)) { setLock('ask'); void unlock(); } else setLock((l) => (l === 'veil' ? 'off' : l));
      awayAt.current = null;
    }));
    stops.push(listen<{ notification?: { data?: { url?: string } } }>('FirebaseMessaging', 'notificationActionPerformed', (e) => {
      const x = pathOf(e?.notification?.data?.url ?? null);
      if (x) go(x);
    }));
    stops.push(listen<{ notification?: { title?: string; body?: string; data?: { url?: string } } }>('FirebaseMessaging', 'notificationReceived', (e) => {
      const n = e?.notification;
      if (!n?.title) return;
      haptic('light');
      setToast({ title: n.title, body: n.body ?? '', url: pathOf(n.data?.url ?? null) });
      router.refresh();
    }));
    stops.push(listen<{ token?: string }>('FirebaseMessaging', 'tokenReceived', (e) => { if (e?.token) props.current.onPushToken(e.token, platform() ?? 'android'); }));
    props.current.onStart?.();
    void call<{ connected: boolean }>('Network', 'getStatus').then((s) => setOffline(s.connected === false)).catch(() => undefined);
    stops.push(listen<{ connected?: boolean }>('Network', 'networkStatusChange', (s) => {
      setOffline(s?.connected === false);
      if (s?.connected) router.refresh();
    }));
    return () => { for (const s of stops) s(); };
  }, [router, unlock, unlockKey]);

  // ---- photo fields: the phone's camera
  useEffect(() => {
    const onClick = (ev: MouseEvent) => {
      const el = ev.target instanceof HTMLInputElement ? ev.target : null;
      if (!el) return;
      const mode = photoModeFor(factsOf(el));
      if (!mode) return;
      ev.preventDefault();
      call<{ base64String?: string; format?: string }>('Camera', 'getPhoto', cameraOptions(mode)).then((photo) => {
        if (!photo?.base64String) return;
        const dt = new DataTransfer();
        dt.items.add(photoFile(photo.base64String, photo.format));
        el.files = dt.files;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        haptic('success');
      }).catch((e) => {
        if (cancelled(e)) return;
        // no camera permission or an older app: the WebView's own chooser
        el.dataset.nativeCamera = 'off';
        el.click();
        delete el.dataset.nativeCamera;
      });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // ---- while locked, the page behind is out of reach
  useEffect(() => {
    if (lock === 'off') return;
    const others = [...document.body.children].filter((n) => !n.hasAttribute('data-app-lock')) as HTMLElement[];
    for (const n of others) n.inert = true;
    if (lock === 'ask') unlockBtn.current?.focus();
    return () => { for (const n of others) n.inert = false; };
  }, [lock]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const { open, close, unlock: unlockStyle } = p.buttons;
  return (
    <>
      {offline && <div className="as-offline" role="status" data-testid="app-offline">No connection. You are seeing the last page that loaded.</div>}
      {toast && (
        <div className="as-toast" role="status" data-testid="app-toast">
          <p className="as-toast__title">{toast.title}</p>
          {toast.body && <p className="as-toast__body">{toast.body}</p>}
          <div className="as-toast__actions">
            {toast.url && <button {...open} type="button" onClick={() => { const u = toast.url!; setToast(null); go(u); }}>Open</button>}
            <button {...close} type="button" className={`${close.className ?? ''} as-toast__close`.trim()} onClick={() => setToast(null)}>Close</button>
          </div>
        </div>
      )}
      {lock !== 'off' && (
        <div className={`as-lock${lock === 'veil' ? ' as-lock--veil' : ''}`} data-app-lock role="dialog" aria-modal="true" aria-labelledby="as-lock-t" data-testid="app-lock">
          <div className="as-lock__in">
            <div className="as-lock__mark" aria-hidden="true">{p.mark}</div>
            <div className="as-lock__rule" aria-hidden="true" />
            <h1 className="as-lock__title" id="as-lock-t">{appName} is locked</h1>
            <p className="as-lock__text">Use {label} to open your account.</p>
            <button {...unlockStyle} ref={unlockBtn} type="button" onClick={() => void unlock()} data-testid="app-unlock">Unlock with {label}</button>
            {typeof p.signOut === 'string'
              ? <form action={p.signOut} method="post" onSubmit={() => { void prefSet(unlockKey, null); }}><button type="submit" className="as-lock__out">Sign out instead</button></form>
              : <form action={async () => { await prefSet(unlockKey, null); await (p.signOut as () => Promise<void>)(); }}><button type="submit" className="as-lock__out">Sign out instead</button></form>}
          </div>
        </div>
      )}
    </>
  );
}
