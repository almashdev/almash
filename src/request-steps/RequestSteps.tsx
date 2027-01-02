'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/** A request in a few short steps inside the brand's own <form>: dates, then details, then the brand's send button. Every step stays in
 *  the form, so what is sent, kept and captured is the whole of it. The brand puts class "rqs-send" around its send button: it shows on
 *  the last step only. Styles: steps.css. */
export type RequestStep = { title: string; body: ReactNode };
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const nameOf = (el: Field) => (el.labels?.[0]?.querySelector(':scope > span')?.textContent || el.labels?.[0]?.textContent || el.getAttribute('aria-label') || el.name).replace(/\s+/g, ' ').trim();

export function RequestSteps({ steps, next = 'Continue', back = 'Back', nextClass = 'btn btn--primary', backClass = 'btn btn--ghost ghost' }: {
  steps: RequestStep[]; next?: string; back?: string; nextClass?: string; backClass?: string;
}) {
  const [at, setAt] = useState(0), [missing, setMissing] = useState<string[]>([]);
  const root = useRef<HTMLDivElement>(null), moved = useRef(false), last = at >= steps.length - 1;
  const go = (n: number) => { moved.current = true; setMissing([]); setAt(n); };
  const forward = useCallback(() => {
    // validity is read without firing "invalid", so the form's own list does not name fields of the steps still to come
    const bad = [...(root.current?.querySelectorAll<Field>(`[data-rqs-step="${at}"] :is(input, select, textarea)`) ?? [])].filter((el) => !el.validity.valid);
    setMissing([...new Set(bad.map(nameOf))]);
    if (bad.length) { bad[0]!.focus(); return; }
    moved.current = true; setAt(at + 1);
  }, [at]);
  useEffect(() => {
    const form = root.current?.closest('form');
    if (!form) return;
    form.dataset.rqs = last ? 'last' : 'mid';
    // before the last step, Enter and any submit go one step on and send nothing
    const key = (e: KeyboardEvent) => { if (!last && e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); forward(); } };
    const submit = (e: Event) => { if (!last) { e.preventDefault(); e.stopImmediatePropagation(); forward(); } };
    // the browser cannot point at a field of a hidden step: show that step
    const invalid = (e: Event) => {
      const step = (e.target as Element).closest<HTMLElement>('[data-rqs-step]');
      if (step?.hidden) { moved.current = true; setAt(Number(step.dataset.rqsStep)); }
    };
    form.addEventListener('keydown', key); form.addEventListener('submit', submit); form.addEventListener('invalid', invalid, true);
    return () => { form.removeEventListener('keydown', key); form.removeEventListener('submit', submit); form.removeEventListener('invalid', invalid, true); };
  }, [last, forward]);
  useEffect(() => {
    if (!moved.current) return;
    root.current?.querySelector<HTMLElement>(`[data-rqs-step="${at}"] > h3`)?.focus({ preventScroll: true });
    if ((root.current?.getBoundingClientRect().top ?? 0) < 0) root.current?.scrollIntoView({ block: 'start' });
  }, [at]);
  return (
    <div className="rqs" ref={root}>
      <p className="rqs-at">Step {at + 1} of {steps.length}</p>
      <div className="rqs-bar" aria-hidden="true">{steps.map((s, i) => <span key={s.title} data-on={i <= at || undefined} />)}</div>
      {steps.map((s, i) => <div key={s.title} className="rqs-step" data-rqs-step={i} hidden={i !== at}><h3 tabIndex={-1}>{s.title}</h3>{s.body}</div>)}
      {missing.length ? <div className="rqs-missing" role="alert"><strong>Still needed:</strong> {missing.join(', ')}</div> : null}
      {steps.length > 1 ? <div className="rqs-nav">
        {at > 0 ? <button type="button" className={backClass} onClick={() => go(at - 1)}>{back}</button> : null}
        {last ? null : <button type="button" className={nextClass} onClick={forward}>{next}</button>}
      </div> : null}
    </div>
  );
}
