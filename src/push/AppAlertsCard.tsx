'use client';
import { useCallback, useEffect, useState } from 'react';
import { call, has, haptic, inApp, platform } from '../native/bridge.ts';

// Phone alerts, in the store app only (hidden in a browser), one copy for every brand (REQ-078): turn them on for this
// phone, choose the topics, send a test. The phone's token is registered with the signed-in person; turning alerts off
// removes it. The brand passes its server actions, its topic words, its Android channel, its intro line and its classes.

export interface PushState { role: 'customer' | 'staff'; all: string[]; topics: string[]; chosen: boolean; this_device: boolean; devices: Array<{ id: string; device: string; platform: string; created_at: string; last_sent_at: string | null; this: boolean }> }
export interface PushActions {
  pushState: (token?: string | null) => Promise<PushState | null>;
  registerPush: (d: { token: string; platform: string; device: string }) => Promise<{ ok: boolean; message?: string }>;
  unregisterPush: (d: { token?: string | null; id?: string }) => Promise<{ ok: boolean }>;
  setPushTopics: (topics: string[]) => Promise<{ ok: boolean; message?: string }>;
  testPush: () => Promise<{ ok: boolean; n: number }>;
}
export interface AppAlertsCardProps {
  appName: string;
  /** The line shown before alerts are on (what the person gets notices about). */
  intro: string;
  actions: PushActions;
  topicLabel: (role: 'customer' | 'staff', topic: string) => { label: string; hint: string };
  /** The Android notification channel (createChannel options). */
  channel: Record<string, unknown>;
  /** localStorage key a PushKeeper reads: set when the person turns alerts off, cleared when on. */
  offKey?: string;
  classes: { section: string; title?: string; list: string; label: string; hint: string; buttons: string; ghost: string; intro?: string; primary: string; msg: string };
  /** Extra attributes for the Turn alerts on button (for example the brand's button-motion marker). */
  primaryProps?: Record<string, string>;
}

const FCM = 'FirebaseMessaging';
const WAIT = 'One moment: this is still working.';

export function AppAlertsCard({ appName, intro, actions: a, topicLabel, channel, offKey, classes: c, primaryProps }: AppAlertsCardProps) {
  const [st, setSt] = useState<PushState | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const app = typeof window !== 'undefined' && inApp() && has(FCM);

  const load = useCallback(async (t: string | null) => { setSt(await a.pushState(t)); }, [a]);
  useEffect(() => {
    if (!app) return;
    let live = true;
    (async () => {
      let t: string | null = null;
      try { const p = (await call<{ receive: string }>(FCM, 'checkPermissions')).receive; if (p === 'granted') t = (await call<{ token?: string }>(FCM, 'getToken')).token ?? null; } catch { t = null; }
      if (live) { setToken(t); await load(t); }
    })();
    return () => { live = false; };
  }, [app, load]);
  if (!app || !st) return null;

  const remember = (off: boolean) => { if (!offKey) return; try { if (off) localStorage.setItem(offKey, '1'); else localStorage.removeItem(offKey); } catch { /* private mode */ } };
  async function turnOn() {
    setBusy(true); setMsg('');
    try {
      const p = (await call<{ receive: string }>(FCM, 'requestPermissions')).receive;
      if (p !== 'granted') { setMsg(`Alerts are off in the phone settings. Open Settings, ${appName}, Notifications to allow them.`); return; }
      if (platform() === 'android') await call(FCM, 'createChannel', channel).catch(() => undefined);
      const t = (await call<{ token?: string }>(FCM, 'getToken')).token ?? null;
      if (!t) { setMsg('This phone could not be set up for alerts. Try again in a moment.'); return; }
      const r = await a.registerPush({ token: t, platform: platform() ?? 'android', device: platform() === 'ios' ? 'iPhone' : 'Android phone' });
      if (!r.ok) { setMsg(r.message ?? 'That did not work. Try again.'); return; }
      remember(false);
      setToken(t); haptic('success'); setMsg('Alerts are on for this phone.'); await load(t);
    } catch { setMsg('That did not work. Try again.'); } finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true); setMsg('');
    remember(true);
    await a.unregisterPush({ token });
    await call(FCM, 'deleteToken').catch(() => undefined);
    setToken(null); setMsg('Alerts are off for this phone.'); await load(null); setBusy(false);
  }
  async function toggle(t: string, on: boolean) {
    const next = on ? [...new Set([...st!.topics, t])] : st!.topics.filter((x) => x !== t);
    setSt({ ...st!, topics: next, chosen: true });
    const r = await a.setPushTopics(next);
    if (!r.ok) setMsg(r.message ?? 'That did not save.');
  }
  return (
    <section className={c.section} aria-labelledby="alerts-h" data-testid="app-alerts-card">
      <h2 id="alerts-h" className={c.title} style={c.title ? undefined : { marginTop: 0 }}>Alerts on this phone</h2>
      {st.this_device ? (
        <>
          <ul className={c.list}>{st.all.map((t) => { const w = topicLabel(st.role, t); return (
            <li key={t}><label className={c.label}><input type="checkbox" role="switch" className="switch" checked={st.topics.includes(t)} onChange={(e) => void toggle(t, e.target.checked)} /> <span><strong>{w.label}</strong><br /><span className={c.hint}>{w.hint}</span></span></label></li>); })}</ul>
          <div className={c.buttons}><button type="button" className={c.ghost} disabled={busy} title={busy ? WAIT : undefined} onClick={async () => { const r = await a.testPush(); setMsg(r.n ? 'A test alert is on its way.' : 'No phone is set up for alerts yet.'); }}>Send a test alert</button>
            <button type="button" className={c.ghost} disabled={busy} title={busy ? WAIT : undefined} onClick={() => void turnOff()}>Turn alerts off</button></div>
        </>
      ) : <><p className={c.intro}>{intro}</p><button {...primaryProps} type="button" className={c.primary} disabled={busy} title={busy ? WAIT : undefined} onClick={() => void turnOn()} data-testid="app-alerts-on">Turn alerts on</button></>}
      <p className={c.msg} role="status" aria-live="polite">{msg}</p>
    </section>
  );
}
