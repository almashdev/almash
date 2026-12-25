'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Outbox } from './core.ts';
import { useDrawn, useUploads, useUploadUser } from './use.ts';

/**
 * The one line, on every page, that says what is still on its way, and lists only what needs the person: a refused file or
 * a save that did not go through. Nothing on its way, nothing on the screen. Put it in the layout that stays while the
 * person moves about, with who is signed in: an opaque id, null when signed out, undefined when the page does not know.
 * `link` is the brand's own link part, so a tap does not load the whole page again.
 */
export function UploadTray({ box, user, onSaved, link }: {
  box: Outbox; user?: string | null; onSaved?: (group: string) => void; link?: (href: string, text: string, className: string) => ReactNode;
}) {
  useUploads(box);
  const drawn = useDrawn();
  useUploadUser(box, user);
  const saved = useRef(onSaved);
  useEffect(() => { saved.current = onSaved; });
  useEffect(() => box.onSaved((g) => saved.current?.(g)), [box]);
  const w = box.words;
  const { going, refused, waiting, bad } = box.tray();
  if (!drawn || (!going.length && !refused.length && !waiting.length && !bad.length)) return null;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const line = [going.length ? `${w.tray(going.length)}${offline ? `: ${w.noConnection}` : ''}.` : '', ...waiting.slice(0, 1).map((f) => `${w.saves(f.label)}.`)].filter(Boolean).join(' ');
  const cls = 'akup-btn akup-btn--sm';
  return (
    <aside className="akup-tray" data-testid="upload-tray" data-ak-card>
      <p role="status">{line}{waiting.length > 1 ? ` (+${waiting.length - 1})` : ''}</p>
      {refused.map((j) => (
        <div key={j.id} className="akup-tray__row"><p role="alert"><b>{j.name || w.photo(1)}</b> {j.error}</p>
          <div className="akup-actions"><button type="button" className={cls} onClick={() => box.retry(j.id)}>{w.retry}</button>
            <button type="button" className={cls} onClick={() => box.remove(j.id)}>{w.remove}</button></div></div>
      ))}
      {bad.map((f) => {
        const lost = box.lost(f);
        return (
          <div key={f.id} className="akup-tray__row"><p role="alert"><b>{w.notSaved(f.label)}.</b> {lost ? w.lost(lost) : f.error}</p>
            <div className="akup-actions">{link ? link(f.href, w.open, cls) : <a className={cls} href={f.href}>{w.open}</a>}
            {lost ? <button type="button" className={cls} onClick={() => box.saveWithout(f.id)}>{w.without}</button>
              : <button type="button" className={cls} onClick={() => box.retry(f.id)}>{w.again}</button>}
            <button type="button" className={cls} onClick={() => { if (window.confirm(w.discardSure(f.label))) box.discard(f.id); }}>{w.discard}</button></div></div>
        );
      })}
    </aside>
  );
}
