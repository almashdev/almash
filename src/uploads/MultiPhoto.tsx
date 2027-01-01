'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Job, Outbox, Result } from './core.ts';
import { useDrawn, useUploads } from './use.ts';

export interface MultiPhotoProps {
  /** the brand's queue (createUploads) */
  box: Outbox;
  /** the record these photos belong to, for example `checkin:<id>`: the form's save waits on it (box.finishWhenSent) */
  group: string;
  sender: string;
  /** sent beside each file: ids only */
  args?: Record<string, string>;
  label: ReactNode; hint?: ReactNode;
  /** the most here, and how many the server already has */
  max?: number; already?: number;
  accept?: string; maxMb?: number;
  /** false for artwork that must arrive as it is */
  shrink?: boolean;
  /** false for an identity document: held in memory only, never on the device */
  keep?: boolean;
  /** true when the route stores the photo for good and no Save follows */
  alone?: boolean;
  camera?: boolean; chooseLabel?: string; disabled?: boolean;
  /** the brand's own quiet button class */
  buttonClass?: string;
  onChange?: (arrived: Result[]) => void;
  testId?: string;
}

/** Many photos at once from the camera roll, or one from the camera. The person can carry on while they send. */
export function MultiPhoto({ box, group, sender, args, label, hint, max = 40, already = 0, accept = 'image/*', maxMb = 25, shrink = true, keep = true, alone = false,
  camera = true, chooseLabel, disabled, buttonClass, onChange, testId = 'multi-photo' }: MultiPhotoProps) {
  useUploads(box);
  const drawn = useDrawn();
  const w = box.words;
  const id = useId();
  const roll = useRef<HTMLInputElement>(null), shot = useRef<HTMLInputElement>(null), first = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null);
  const [note, setNote] = useState('');
  const jobs = drawn ? box.group(group) : [];
  const room = Math.max(0, max - already - jobs.length);
  const btn = buttonClass ?? 'akup-btn';

  useEffect(() => box.show(group), [box, group]);
  const seen = useRef('');
  useEffect(() => {
    const now = jobs.filter((j) => j.state === 'done').map((j) => j.id).join();
    if (now !== seen.current) { seen.current = now; onChange?.(box.results(group)); }
  });

  function add(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = '';   // the same photo can be picked again after Remove
    if (!files.length) return;
    let signedOut = false;
    for (const f of files.slice(0, room)) {
      if (box.add({ group, file: f, name: f.name, sender, args, limit: { accept, bytes: maxMb * 1024 * 1024 }, shrink, keep, alone }) === null) signedOut = true;
    }
    setNote(signedOut ? w.signIn : files.length > room ? w.over(files.length - room, max) : '');
  }
  function remove(j: Job, at: number) {
    box.remove(j.id); setNote('');
    // the keyboard stays where it was: the next photo, else the button
    requestAnimationFrame(() => { const left = list.current?.querySelectorAll<HTMLButtonElement>('[data-remove]'); (left?.[Math.min(at, left.length - 1)] ?? first.current)?.focus(); });
  }

  return (
    <div className="akup" role="group" aria-labelledby={`${id}-l`} aria-describedby={hint ? `${id}-h` : undefined} data-testid={testId}>
      <p className="akup-label" id={`${id}-l`}>{label}</p>
      {hint ? <p className="akup-hint" id={`${id}-h`}>{hint}</p> : null}
      <div className="akup-actions">
        <button type="button" ref={first} className={btn} disabled={disabled || room === 0} onClick={() => roll.current?.click()}>{chooseLabel ?? w.choose}</button>
        {camera ? <button type="button" className={`${btn} akup-camera`} disabled={disabled || room === 0} onClick={() => shot.current?.click()}>{w.camera}</button> : null}
      </div>
      <input ref={roll} type="file" multiple={max > 1} accept={accept} hidden tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.currentTarget)} data-testid={`${testId}-input`} />
      {camera ? <input ref={shot} type="file" accept="image/*" capture="environment" hidden tabIndex={-1} aria-hidden="true" onChange={(e) => add(e.currentTarget)} /> : null}
      <p className="akup-note" role="status">{[note, drawn ? box.line(group) : ''].filter(Boolean).join(' ')}</p>
      {jobs.length ? (
        <ul className="akup-list" ref={list}>
          {jobs.map((j, i) => {
            const bad = j.state === 'refused';
            return (
              <li key={j.id} className={bad ? 'akup-item akup-item--bad' : 'akup-item'} data-state={j.state}>
                <Thumb job={j} />
                <p className="akup-state">{bad ? <><b>{j.name || w.photo(i + 1)}</b> {j.error}</>
                  : j.state === 'done' ? w.done : j.state === 'sending' ? `${w.sending}${j.progress ? ` ${j.progress}%` : ''}` : j.error ? w.retrying : w.waiting}</p>
                <div className="akup-actions">
                  {bad ? <button type="button" className="akup-btn akup-btn--sm" aria-label={`${w.retry} ${w.photo(i + 1)}`} onClick={() => box.retry(j.id)}>{w.retry}</button> : null}
                  <button type="button" data-remove className="akup-btn akup-btn--sm" aria-label={`${w.remove} ${w.photo(i + 1)}`} onClick={() => remove(j, i)}>{w.remove}</button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

// a small drawing, not the photo itself: twelve full photos on screen are too much for a phone's memory
function Thumb({ job }: { job: Job }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const { id } = job;
  const file = useRef(job.file);
  useEffect(() => {
    let off = false;
    const f = file.current as unknown as Blob | null;
    if (!f || !f.type.startsWith('image/')) return;
    createImageBitmap(f, { resizeWidth: 240, resizeQuality: 'medium' }).then((b) => {
      const c = ref.current;
      if (!off && c) {
        c.width = c.height = 240;
        const k = Math.max(240 / b.width, 240 / b.height);
        c.getContext('2d')?.drawImage(b, (240 - b.width * k) / 2, (240 - b.height * k) / 2, b.width * k, b.height * k);
        setDrawn(true);
      }
      b.close();
    }).catch(() => { /* HEIC outside Safari: its name is shown */ });
    return () => { off = true; };
  }, [id]);
  return (
    <div className="akup-thumb" aria-hidden="true">
      <canvas ref={ref} hidden={!drawn} />
      {drawn ? null : <span>{job.type === 'application/pdf' ? 'PDF' : job.name || 'Photo'}</span>}
    </div>
  );
}
