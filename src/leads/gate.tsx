'use client';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { count, known, leadsOptions, passed, post, remember, skipNow } from './client.ts';
import { formatPhone, phoneOf, photoLocked, type GateKind } from './model.ts';

// The phone box, on taps only: every photo stays in the page's HTML, so search engines and people without scripts miss nothing.
// A native modal dialog: Tab stays in it, Escape and Close leave it, and the focus goes back to what was pressed.

/** Asks for the number once and then runs `go`. `box` is drawn by the caller, beside its gallery or calendar. */
export function usePhoneBox(): { ask: (kind: GateKind, go: () => void, close?: () => void) => void; box: ReactNode } {
  const [open, setOpen] = useState<{ kind: GateKind; go: () => void; close?: () => void } | null>(null);
  const from = useRef<HTMLElement | null>(null), busy = useRef(false);
  const ask = useCallback((kind: GateKind, go: () => void, close?: () => void) => {
    if (!leadsOptions().rules[kind] || passed()) return go();
    if (busy.current) return;
    busy.current = true; from.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    void known().then((ok) => { busy.current = false; if (ok) return go(); setOpen({ kind, go, close }); count('shown', kind); });
  }, []);
  const end = (then?: () => void) => { setOpen(null); requestAnimationFrame(() => { if (from.current?.isConnected) from.current.focus({ preventScroll: true }); }); then?.(); };
  return { ask, box: open ? <PhoneBox kind={open.kind} onGiven={() => { remember(); end(open.go); }} onSkip={() => { skipNow(); count('skipped', open.kind); end(open.go); }} onClose={() => { count('closed', open.kind); end(open.close); }} /> : null };
}
/** For a gallery: `show(i, go)` runs go at once for a free photo, and after the box for the others. `locked(i)` marks them. */
export function usePhotoGate(total: number): { show: (index: number, go: () => void, close?: () => void) => void; locked: (index: number) => boolean; box: ReactNode } {
  const { ask, box } = usePhoneBox(), [asks, setAsks] = useState(false);
  // known in the browser only, so the first render matches the server's
  useEffect(() => { const t = setTimeout(() => setAsks(!passed()), 0); return () => clearTimeout(t); }, [box]);
  const show = useCallback((i: number, go: () => void, close?: () => void) => { if (photoLocked(i, total, leadsOptions().rules)) ask('photos', go, close); else go(); }, [ask, total]);
  return { show, locked: (i) => asks && photoLocked(i, total, leadsOptions().rules), box };
}

function PhoneBox({ kind, onGiven, onSkip, onClose }: { kind: GateKind; onGiven: () => void; onSkip: () => void; onClose: () => void }) {
  const id = useId(), ref = useRef<HTMLDialogElement>(null), { words: w, rules, signIn, privacy } = leadsOptions();
  const [phone, setPhone] = useState(''), [offers, setOffers] = useState(false), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); d?.querySelector<HTMLInputElement>('input[type="tel"]')?.focus(); return () => d?.close(); }, []);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneOf(phone)) { setBad(w.bad); ref.current?.querySelector<HTMLInputElement>('input[type="tel"]')?.focus(); return; }
    setBusy(true); setBad('');
    try {
      const r = await post({ op: 'phone', kind, phone, offers }), a = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (a.ok) return onGiven();
      setBad(a.message ?? w.failed);
    } catch { setBad(w.failed); }
    setBusy(false);
  };
  return (
    <dialog ref={ref} className="akpb" aria-labelledby={`${id}t`} aria-describedby={`${id}w`} data-ak-modal data-testid="phone-box" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form className="akpb-in" onSubmit={send} noValidate>
        <button type="button" className="akpb-x" aria-label={w.close} onClick={onClose}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
        <h2 id={`${id}t`}>{w.title}</h2>
        <p id={`${id}w`}>{w.why[kind]}</p>
        <label className="akpb-f"><span>{w.label}</span><input type="tel" name="phone" inputMode="tel" autoComplete="tel" placeholder="(416) 555-0134" value={phone} onChange={(e) => { setPhone(formatPhone(e.target.value)); setBad(''); }} aria-invalid={!!bad || undefined} aria-describedby={`${id}e`} /></label>
        <p id={`${id}e`} className="akpb-bad" role="alert">{bad}</p>
        <label className="akpb-c"><input type="checkbox" name="offers" checked={offers} onChange={(e) => setOffers(e.target.checked)} /><span>{w.offers}</span></label>
        <button className="akpb-go" disabled={busy} aria-busy={busy}>{w.send}</button>
        <div className="akpb-more"><a href={`${signIn}?next=${encodeURIComponent(location.pathname + location.search)}`} rel="nofollow">{w.signIn}</a>{rules.skip ? <button type="button" onClick={onSkip}>{w.skip}</button> : null}</div>
        <p className="akpb-s">{w.use} <a href={privacy} target="_blank" rel="noopener">Privacy</a></p>
      </form>
    </dialog>
  );
}
