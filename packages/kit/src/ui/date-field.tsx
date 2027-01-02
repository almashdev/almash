'use client';
// The kit's date fields (REQ-159): swap `<input type="date">` for `<DateField>` and the form posts the same name and the same
// YYYY-MM-DD. Styles: "@almash/kit/ui/date-field.css". The calendar opens beside the field on a computer and as a sheet on a phone.
import { useEffect, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FAR_FUTURE, FAR_PAST, MONTHS, WEEKDAYS, addDays, addMonths, allowed, clamp, longDay, pickRange, pretty, problem, sameDayIn, typedDay, weekday, type Limits } from './date-field-logic.ts';

const PHONE = '(max-width: 43.99rem)';
const ICON = <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5.5h14v11H3zM3 9h14M6.5 3v4M13.5 3v4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
const Arrow = ({ d }: { d: string }) => <svg viewBox="0 0 20 20" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" /></svg>;

function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const set = () => setPhone(mq.matches);
    set(); mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
  }, []);
  return phone;
}

function Calendar({ months, from, to, limits, onPick }: { months: 1 | 2; from: string; to: string; limits: Limits; onPick: (day: string) => void }) {
  const min = limits.min || FAR_PAST, max = limits.max || FAR_FUTURE;
  const [today] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [focus, setFocus] = useState(() => clamp(from || today, min, max));
  const [view, setView] = useState(() => focus.slice(0, 7));
  const root = useRef<HTMLDivElement>(null);
  const move = useRef(false); // a key moved the day: put the keyboard on it after this render
  // the focused day is always in a month on screen
  const shown = focus.slice(0, 7) < view ? focus.slice(0, 7) : focus.slice(0, 7) > addMonths(view, months - 1) ? addMonths(focus.slice(0, 7), 1 - months) : view;
  useEffect(() => {
    if (!move.current) return;
    move.current = false;
    root.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
  });

  const show = (wanted: string) => {
    const month = clamp(wanted, min.slice(0, 7), max.slice(0, 7));
    setView(month); setFocus(clamp(sameDayIn(focus, month), min, max));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const day = (e.target as HTMLElement).dataset.date;
    if (!day) return;
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday(day), End: 6 - weekday(day) };
    const page = e.key === 'PageDown' ? 1 : e.key === 'PageUp' ? -1 : 0;
    if (!page && !(e.key in steps)) return;
    e.preventDefault();
    const next = clamp(page ? sameDayIn(day, addMonths(day.slice(0, 7), page * (e.shiftKey ? 12 : 1))) : addDays(day, steps[e.key]!), min, max);
    move.current = true; setFocus(next);
  };
  const year = Number(shown.slice(0, 4));

  return (
    <div className="df-cal" ref={root} onKeyDown={onKey}>
      <div className="df-cal__head">
        <button type="button" className="df-cal__step" aria-label="Previous month" disabled={shown <= min.slice(0, 7)} onClick={() => show(addMonths(shown, -1))}><Arrow d="M12.5 4l-6 6 6 6" /></button>
        <select aria-label="Month" value={shown.slice(5)} onChange={(e) => show(`${year}-${e.target.value}`)}>
          {MONTHS.map((m, i) => {
            const n = String(i + 1).padStart(2, '0'), month = `${year}-${n}`;
            return month < min.slice(0, 7) || month > max.slice(0, 7) ? null : <option key={m} value={n}>{m}</option>;
          })}
        </select>
        <select aria-label="Year" value={year} onChange={(e) => show(`${e.target.value}-${shown.slice(5)}`)}>
          {Array.from({ length: Number(max.slice(0, 4)) - Number(min.slice(0, 4)) + 1 }, (_, i) => Number(min.slice(0, 4)) + i).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <button type="button" className="df-cal__step" aria-label="Next month" disabled={addMonths(shown, months - 1) >= max.slice(0, 7)} onClick={() => show(addMonths(shown, 1))}><Arrow d="M7.5 4l6 6-6 6" /></button>
      </div>
      <div className="df-cal__months">
        {Array.from({ length: months }, (_, i) => addMonths(shown, i)).map((month) => {
          const first = `${month}-01`;
          const cells: (string | null)[] = Array(weekday(first)).fill(null);
          for (let d = first; d.startsWith(month); d = addDays(d, 1)) cells.push(d);
          while (cells.length % 7) cells.push(null);
          const name = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
          return (
            <div key={month}>
              {months === 2 && <div className="df-cal__name" aria-hidden="true">{name}</div>}
              <table role="grid" aria-label={name}>
                <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col" abbr={d}>{d.slice(0, 2)}</th>)}</tr></thead>
                <tbody>{Array.from({ length: cells.length / 7 }, (_, r) => (
                  <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map((day, c) => {
                    if (!day) return <td key={c} />;
                    const off = !allowed(day, limits), start = day === from, end = day === to;
                    const cls = ['df-cal__day', off && 'is-off', day === today && 'is-today', start && 'is-start', end && 'is-end', from && to && day > from && day < to && 'is-in'].filter(Boolean).join(' ');
                    return (
                      <td key={c} aria-selected={start || end || (!!from && !!to && day > from && day < to)}>
                        <button type="button" className={cls} data-date={day} tabIndex={day === focus ? 0 : -1} aria-disabled={off || undefined}
                          aria-current={day === today ? 'date' : undefined} aria-pressed={start || end}
                          aria-label={`${longDay(day)}${off ? ', not available' : ''}`} onClick={() => { setFocus(day); if (!off) onPick(day); }}>{Number(day.slice(8))}</button>
                      </td>
                    );
                  })}</tr>
                ))}</tbody>
              </table>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Native = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'min' | 'max' | 'size'>;
interface End extends Native { value?: string; defaultValue?: string; min?: string; label?: ReactNode }

/** One or two day fields that share one calendar. Each end is a visible text box (typed or picked) and a hidden box that holds
 *  the name and the YYYY-MM-DD. The hidden box is the one that changes, so `onChange`, form listeners and KeepForm see a real event. */
function Dates({ ends, max, disabledDates, onValues }: { ends: End[]; max?: string; disabledDates?: readonly string[]; onValues?: (v: string[]) => void }) {
  const auto = useId();
  const range = ends.length === 2;
  const phone = usePhone();
  const [inner, setInner] = useState(() => ends.map((e) => e.defaultValue ?? ''));
  const values = ends.map((e, i) => e.value ?? inner[i]!);
  const [typing, setTyping] = useState<(string | null)[]>(() => ends.map(() => null));
  const [open, setOpen] = useState<0 | 1 | null>(null);
  const [said, setSaid] = useState('');
  const [host, setHost] = useState<Element | null>(null);
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const held = useRef<(HTMLInputElement | null)[]>([]);
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  const pop = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const grab = useRef(true);
  const batch = useRef(false); // several boxes are being written: report them once, after
  const [title, setTitle] = useState('');

  const limits = (i: number): Limits => ({ min: ends[i]!.min || undefined, max, disabled: disabledDates });
  const setAt = <T,>(a: T[], i: number, v: T) => a.map((x, j) => (j === i ? v : x));
  const write = (i: number, v: string) => {
    const el = held.current[i];
    if (!el || el.value === v) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const changed = (i: number, e: ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setInner((a) => setAt(a, i, v));
    ends[i]!.onChange?.(e);
    if (!batch.current) onValues?.(setAt(values, i, v));
  };
  const writeAll = (next: string[]) => {
    batch.current = true;
    next.forEach((v, i) => { if (v !== values[i]) write(i, v); });
    batch.current = false;
    if (next.some((v, i) => v !== values[i])) onValues?.(next);
  };
  // the field's own words, from its label (`label`, the brand's <label> around it or one pointing at it)
  const nameOf = (i: number) => {
    const own = fields.current[i]?.labels?.[0];
    const copy = own?.cloneNode(true) as HTMLElement | undefined;
    copy?.querySelectorAll('.df, .df-pop, select').forEach((x) => x.remove());
    return ends[i]!['aria-label'] || copy?.textContent?.trim() || '';
  };

  // the browser's own "cannot send" message, for typed text and for a value the page set that is outside the limits
  useEffect(() => {
    ends.forEach((_, i) => fields.current[i]?.setCustomValidity(problem(typing[i]!, values[i]!, limits(i), i === 1 ? values[0] : '')));
    // a field wrapped in the brand's own <label> is named by its words, not by the calendar button's too
    ends.forEach((end, i) => {
      const el = fields.current[i], name = nameOf(i);
      if (!el || !name) return;
      el.parentElement?.querySelector('.df__open')?.setAttribute('aria-label', `Open calendar: ${name}`);
      if (el.closest('label') && !end['aria-labelledby']) el.setAttribute('aria-label', name);
    });
  });
  // a reset form goes back to what the page started with
  useEffect(() => {
    const form = held.current[0]?.form;
    if (!form) return;
    const reset = () => { setInner(ends.map((e) => e.defaultValue ?? '')); setTyping(ends.map(() => null)); };
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  });

  const close = (focus = true) => { setOpen(null); setSaid(''); if (focus) back.current?.focus({ preventScroll: true }); };
  const show = (i: 0 | 1, from: HTMLElement, takeFocus: boolean) => {
    if (ends[i]!.disabled || ends[i]!.readOnly) return;
    back.current = from; grab.current = takeFocus; setSaid(''); setTitle(nameOf(i));
    // inside an open <dialog> the calendar must be in the dialog, or it is drawn behind it
    setHost(from.closest('dialog[open]') ?? document.body);
    setOpen(i);
  };

  useEffect(() => {
    if (open === null) return;
    // the scrim closes on its own click: closing on the press would let the tap fall through to the page
    const outside = (e: Event) => { const t = e.target as Element; if (!t.classList?.contains('df-scrim') && !pop.current?.contains(t) && !boxes.current.some((b) => b?.contains(t))) close(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', esc, true);
    const overflow = document.documentElement.style.overflow;
    const place = () => {
      const el = pop.current, box = boxes.current[open];
      if (!el || !box) return;
      if (phone) { el.style.left = el.style.top = ''; return; }
      const r = box.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
      el.style.left = `${Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8))}px`;
      const below = r.bottom + 6, above = r.top - 6 - h;
      el.style.top = `${Math.max(8, below + h > window.innerHeight - 8 && above >= 8 ? above : Math.min(below, window.innerHeight - h - 8))}px`;
    };
    place();
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    if (phone) document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
      document.documentElement.style.overflow = overflow;
    };
  }, [open, phone, host]);

  const pick = (day: string) => {
    setTyping(ends.map(() => null));
    if (!range) { write(0, day); close(); return; }
    const r = pickRange({ from: values[0]!, to: values[1]! }, open!, day, { min: ends[0]!.min, max, disabled: disabledDates });
    if (r.refused) return setSaid(r.refused);
    writeAll([r.from, r.to]);
    if (r.next === null) return close();
    setSaid(r.next ? 'Now pick the last day.' : 'Now pick the first day.'); setOpen(r.next); back.current = fields.current[1] ?? back.current;
  };
  // Tab stays in the calendar while it has the keyboard
  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const all = [...pop.current!.querySelectorAll<HTMLElement>('button:not([disabled]), select')].filter((x) => x.tabIndex >= 0);
    const edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus(); }
  };

  const sheet = open === null ? null : (
    <>
      {phone && <div className="df-scrim" onClick={() => close()} />}
      <div className="df-pop" role="dialog" aria-modal={phone || undefined} aria-label={range ? 'Choose the first and last day' : title ? `Choose a date: ${title}` : 'Choose a date'} ref={pop} onKeyDown={trap}>
        {range && <div className="df-pop__sides">{(['First day', 'Last day'] as const).map((word, i) => (
          <button key={word} type="button" className="df-pop__side" aria-pressed={open === i} onClick={() => {
              setOpen(i as 0 | 1); setSaid('');
              requestAnimationFrame(() => pop.current?.querySelector<HTMLButtonElement>('[data-date][tabindex="0"]')?.focus({ preventScroll: true }));
            }}>
            <small>{typeof ends[i]!.label === 'string' ? ends[i]!.label : word}</small>{values[i] ? pretty(values[i]!) : 'Pick a day'}
          </button>))}</div>}
        <CalendarFor take={grab} months={range && !phone ? 2 : 1} from={values[0]!} to={range ? values[1]! : values[0]!} limits={range ? { min: ends[0]!.min, max, disabled: disabledDates } : limits(0)} onPick={pick} />
        <p className="df-pop__said" role="status">{said}</p>
        <div className="df-pop__foot">
          <button type="button" className="df-pop__clear" onClick={() => { setTyping(ends.map(() => null)); writeAll(ends.map(() => '')); close(); }}>Clear</button>
          <button type="button" className="df-pop__done" onClick={() => close()}>Done</button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {ends.map((end, i) => {
        const { value: _v, defaultValue: _d, min: _m, label, id: idProp, name, form, className, onChange: _c, onClick, onBlur, onFocus, onKeyDown, placeholder, disabled, readOnly, autoFocus, ...rest } = end;
        const id = idProp ?? `${auto}-${i}`;
        const value = values[i]!;
        const field = (
          <div className="df" ref={(el) => { boxes.current[i] = el; }}>
            <input {...rest} ref={(el) => { fields.current[i] = el; }} id={id} type="text" className={`df__text ${className ?? 'df__input'}`} data-keep="off" autoComplete="off"
              inputMode="numeric" placeholder={placeholder ?? 'YYYY-MM-DD'} disabled={disabled} readOnly={readOnly} autoFocus={autoFocus}
              aria-haspopup="dialog" value={typing[i] ?? (value ? pretty(value) : '')}
              // a phone's box is for typing: the sheet would cover the keyboard, so there the calendar button opens it
              onClick={(e) => { onClick?.(e); if (!phone) show(i as 0 | 1, e.currentTarget, false); }}
              onFocus={(e) => {
                onFocus?.(e);
                if (readOnly || !value) return;
                // the words become the typed form at once, selected, so typing or a paste replaces the whole date
                const el = e.currentTarget;
                el.value = value; el.select();
                setTyping((a) => setAt(a, i, value));
              }}
              onChange={(e) => {
                const text = e.target.value;
                setTyping((a) => setAt(a, i, text));
                // while it is partly typed the last good day stays ("2027-01-1" is on its way to the 18th)
                if (!text.trim() || /^\d{4}\D?\d{2}\D?\d{2}$/.test(text.trim())) { const day = typedDay(text); if (day || !text.trim()) write(i, day); }
              }}
              onBlur={(e) => { const day = typedDay(typing[i] ?? ''); if (day) write(i, day); setTyping((a) => (a[i] && !typedDay(a[i]!) ? a : setAt(a, i, null))); onBlur?.(e); }}
              onKeyDown={(e) => {
                onKeyDown?.(e);
                if (e.key === 'Enter') { const day = typedDay(typing[i] ?? ''); if (day) write(i, day); }
                if (e.key === 'ArrowDown') { e.preventDefault(); show(i as 0 | 1, e.currentTarget, true); }
                else if (e.key === 'Tab' || e.key === 'Enter') setOpen(null);
              }} />
            <input type="text" hidden ref={(el) => { held.current[i] = el; }} name={name} form={form} disabled={disabled} value={value} onChange={(e) => changed(i, e)} />
            <button type="button" className="df__open" aria-label="Open calendar" aria-haspopup="dialog" aria-expanded={open === i} disabled={disabled || readOnly}
              onClick={(e) => { e.preventDefault(); if (open === i) close(); else show(i as 0 | 1, e.currentTarget, true); }}>{ICON}</button>
          </div>
        );
        return label ? <div key={i} className="df-field"><label htmlFor={id}>{label}</label>{field}</div> : <div key={i} className="df-field">{field}</div>;
      })}
      {host && sheet && createPortal(sheet, host)}
    </>
  );
}

/** The calendar takes the keyboard only when it was opened to be used with it (not when a click put the caret in the text box). */
function CalendarFor({ take, ...p }: Parameters<typeof Calendar>[0] & { take: { current: boolean } }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (take.current) box.current?.querySelector<HTMLButtonElement>('[data-date][tabindex="0"]')?.focus({ preventScroll: true }); }, [take]);
  return <div ref={box}><Calendar {...p} /></div>;
}

/** The props of `<input type="date">` (name, id, value, defaultValue, min, max, required, disabled, onChange, className), plus
 *  `disabledDates` and an optional `label`. `onChange` gets a real event: `e.target.value` is YYYY-MM-DD or ''. */
export interface DateFieldProps extends End { max?: string; disabledDates?: readonly string[] }
export function DateField({ max, disabledDates, ...end }: DateFieldProps) {
  return <Dates ends={[end]} max={max} disabledDates={disabledDates} />;
}

/** A first and a last day that share one calendar (two months on a computer). Posts `startName` and `endName`, each YYYY-MM-DD.
 *  The two fields are siblings, so the page's own grid lays them out. */
export interface DateRangeFieldProps {
  startName?: string; endName?: string; startLabel?: ReactNode; endLabel?: ReactNode;
  start?: string; end?: string; defaultStart?: string; defaultEnd?: string;
  min?: string; max?: string; disabledDates?: readonly string[]; required?: boolean; disabled?: boolean; className?: string;
  onChange?: (v: { from: string; to: string }) => void;
}
export function DateRangeField({ startName = 'start', endName = 'end', startLabel = 'First day', endLabel = 'Last day', start, end, defaultStart, defaultEnd, min, max, disabledDates, required, disabled, className, onChange }: DateRangeFieldProps) {
  const shared = { required, disabled, className, min };
  return <Dates max={max} disabledDates={disabledDates} onValues={([from = '', to = '']) => onChange?.({ from, to })} ends={[
    { ...shared, name: startName, label: startLabel, value: start, defaultValue: defaultStart },
    { ...shared, name: endName, label: endLabel, value: end, defaultValue: defaultEnd },
  ]} />;
}
