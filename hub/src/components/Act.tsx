'use client';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { act } from '@/app/actions';
import { choices } from '@/lib/ui/choices';
import { fitsPill } from '../../../packages/kit/src/ui/fits-pill.ts';
import { showPill } from '../../../packages/kit/src/ui/pill.ts';
import { keepUntilClosed } from '@/lib/ui/kept';
import { tellIfStale } from '../../../packages/kit/src/client-error/recover.ts';

// The portal's action control (the shared admin-shell pattern): one button, optionally a dialog with typed fields or a
// confirmation; the server and the database decide, and a refusal is shown as written. A result the person must copy
// (a setup password, a new key) stays on screen until they close it; every other success is one short line at the top. Keyboard: Enter submits, Esc closes.
export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'time' | 'datetime' | 'select' | 'bool' | 'email' | 'tel' | 'password' | 'list';
export interface Field { name: string; label: string; type?: FieldType; options?: Array<[string, string]>; required?: boolean; hint?: string; value?: unknown; placeholder?: string }
type Result = { ok: true; data?: unknown; show?: string } | { ok: false; message: string; fieldErrors?: Record<string, string> };

function initial(f: Field): string | boolean {
  if (f.type === 'bool') return Boolean(f.value);
  if (f.value === null || f.value === undefined) return '';
  if (f.type === 'list' && Array.isArray(f.value)) return f.value.join(', ');
  return String(f.value);
}
export function convert(f: Field, raw: string | boolean): { v?: unknown; err?: string } {
  if (f.type === 'bool') return { v: Boolean(raw) };
  const s = String(raw ?? '').trim();
  if (!s) return f.required ? { err: 'Required.' } : { v: undefined };
  if (f.type === 'number') { const n = Number(s.replace(/[$,\s]/g, '')); return Number.isFinite(n) ? { v: n } : { err: 'Enter a number.' }; }
  if (f.type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? { v: s } : { err: 'Enter an email address, such as name@example.com.' };
  if (f.type === 'tel') { const d = s.replace(/\D/g, ''), n = s.startsWith('+') ? d : d.length === 10 ? `1${d}` : d; return n.length >= 8 && n.length <= 15 && (s.startsWith('+') || n.length === 11 && n[0] === '1') ? { v: `+${n}` } : { err: 'Enter the number with its area code, such as 416 555 0100.' }; }
  if (f.type === 'datetime') { const d = new Date(s); return Number.isNaN(d.getTime()) ? { err: 'Enter a date and time.' } : { v: d.toISOString() }; }
  if (f.type === 'list') return { v: s.split(',').map((x) => x.trim()).filter(Boolean) };
  return { v: s };
}

function Input({ f, value, set, err, idp }: { f: Field; value: string | boolean; set: (v: string | boolean) => void; err?: string; idp: string }) {
  const id = `${idp}-${f.name}`;
  const desc = [err ? `${id}-err` : '', f.hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  if (f.type === 'bool') return (
    <div className="field"><label className="check" htmlFor={id}><input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} /> {f.label}</label>
      {f.hint && <p className="hint" id={`${id}-hint`}>{f.hint}</p>}</div>);
  const common = { id, value: String(value), 'aria-invalid': err ? true : undefined, 'aria-describedby': desc, required: f.required, placeholder: f.placeholder };
  return (
    <div className={`field${err ? ' has-error' : ''}`}>
      <label className="label" htmlFor={id}>{f.label}</label>
      {f.type === 'select' ? (
        <select className="input" {...common} onChange={(e) => set(e.target.value)}>
          {choices(f.options ?? [], !!f.required, String(value)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ) : f.type === 'textarea' ? (
        <textarea className="input" rows={Math.min(12, Math.max(3, Math.ceil(String(f.value ?? '').length / 60)))} {...common} onChange={(e) => set(e.target.value)} />
      ) : (
        <input className="input" {...common} onChange={(e) => set(e.target.value)}
          type={f.type === 'datetime' ? 'datetime-local' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : f.type === 'password' ? 'password' : 'text'} autoComplete={f.type === 'password' ? 'new-password' : undefined} inputMode={f.type === 'number' ? 'numeric' : undefined} />
      )}
      {f.hint && <p className="hint" id={`${id}-hint`}>{f.hint}</p>}
      {err && <p className="error" role="alert" id={`${id}-err`}>{err}</p>}
    </div>
  );
}

export function Act({ action, payload = {}, fields = [], label, confirm, variant = 'ghost', title, done = 'Done.', testId, inline, submitLabel, guide }: {
  action: string; payload?: Record<string, unknown>; fields?: Field[]; label: string; confirm?: string; variant?: 'primary' | 'ghost' | 'danger';
  title?: string; done?: string; testId?: string; inline?: boolean; submitLabel?: string; guide?: string;
}) {
  const router = useRouter();
  const idp = useId().replace(/:/g, '');
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Result | null>(null);
  const fresh = () => Object.fromEntries(fields.map((f) => [f.name, initial(f)]));
  const [vals, setVals] = useState<Record<string, string | boolean>>(fresh);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const dlg = useRef<HTMLDialogElement>(null);
  const needsDialog = !inline && (fields.length > 0 || !!confirm);
  // the pop-up is made when it is opened (a list of 500 rows has three of these each) and starts from today's values
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && !dlg.current?.open) dlg.current?.showModal(); }, [open]);

  const run = () => {
    const out: Record<string, unknown> = {}; const e: Record<string, string> = {};
    for (const f of fields) { const r = convert(f, vals[f.name] ?? ''); if (r.err) e[f.name] = r.err; else if (r.v !== undefined) out[f.name] = r.v; }
    setErrs(e);
    if (Object.keys(e).length) return;
    start(async () => {
      let r: Result;
      try { r = (await act(action, { ...payload, ...out })) as Result; }
      catch (x) { if (!tellIfStale(x)) setRes({ ok: false, message: 'That did not go through. Check your connection and try again.' }); return; }
      setRes(r);
      if (!r.ok && r.fieldErrors) setErrs(r.fieldErrors);
      if (r.ok) {
        dlg.current?.close();
        const said = r.show ?? done;
        if (!fitsPill(said)) keepUntilClosed(said, /shown once/.test(said)); else if (!inline) showPill({ message: said });
        router.refresh();
      }
    });
  };
  const cls = `btn btn--sm ${variant === 'primary' ? 'btn--primary' : variant === 'danger' ? 'btn--danger' : 'btn--ghost'}`;
  const form = (
    <form className="h-form" noValidate onSubmit={(e) => { e.preventDefault(); run(); }}>
      {confirm && <p className="small">{confirm}</p>}
      {fields.map((f) => <Input key={f.name} f={f} idp={idp} value={vals[f.name] ?? ''} set={(v) => setVals((s) => ({ ...s, [f.name]: v }))} err={errs[f.name]} />)}
      {res && !res.ok && <p className="alert" role="alert">{res.message}</p>}
      <div className="row">
        <button className={`btn btn--sm ${variant === 'danger' ? 'btn--danger' : 'btn--primary'}`} type="submit" disabled={pending} title={pending ? 'Working on it' : undefined} data-testid={testId ? `${testId}-submit` : undefined} data-guide="act-submit">{pending ? 'Working' : submitLabel ?? label}</button>
        {needsDialog && <button className="btn btn--ghost btn--sm" type="button" onClick={() => dlg.current?.close()}>Cancel</button>}
      </div>
    </form>
  );
  if (inline) return <div className="h-inline">{form}{res?.ok ? <p className="small" role="status">{done}</p> : null}</div>;
  return (
    <>
      <button className={cls} type="button" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-testid={testId} data-guide={guide} aria-haspopup={needsDialog ? 'dialog' : undefined}
        onClick={() => { setRes(null); if (needsDialog) { setVals(fresh()); setErrs({}); setOpen(true); } else run(); }}>{pending ? 'Working' : label}</button>
      {!needsDialog && res && !res.ok && <span className="h-err" role="alert">{res.message}</span>}
      {needsDialog && open && (
        <dialog ref={dlg} className="h-dialog" aria-labelledby={`${idp}-t`} onClose={() => { setRes(null); setOpen(false); }}>
          <h2 id={`${idp}-t`}>{title ?? label}</h2>
          {form}
        </dialog>
      )}
    </>
  );
}
