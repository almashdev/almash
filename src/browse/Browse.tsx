'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';
import Link from '../ui/Link.tsx';
import { change, choose, chosen, cleared, count, hrefOf, inUse, isOn, live, OPEN, pageList, toggle, untoldLine, type BrowseState, type Choice, type Filter } from './logic.ts';

export interface BrowseProps {
  path: string; filters: Filter[]; state: BrowseState; sorts: Choice[]; total: number; page: number; pages: number;
  /** what the list holds: one, many */ noun: [string, string];
  /** a line beside the count, such as what the dates left out */ note?: ReactNode;
  children: ReactNode;
}
const SHOWN = 7;

/** One list with its filters: a row of categories, a panel at the side (a sheet on a phone), the filters in use, the order and
 *  the pages. Everything is a link or a plain form, so it works before the script; with it, a change applies at once. */
export function Browse({ path, filters, state, sorts, total, page, pages, noun, note, children }: BrowseProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState<string[]>([]);
  const panel = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const go = (s: BrowseState) => start(() => router.push(hrefOf(path, s), { scroll: false }));
  const set = (patch: Record<string, string>) => go(change(state, patch));
  const lead = filters.find((f): f is Extract<Filter, { kind: 'one' }> => f.kind === 'one' && !!f.lead);
  const rest = filters.filter((f) => f !== lead), used = inUse(rest, state), leads = lead ? live(lead.options, chosen(state, lead.key)) : [];

  useEffect(() => {
    if (!open) return;
    const back = button.current, body = document.body.style;
    body.overflow = 'hidden'; panel.current?.querySelector<HTMLElement>('button')?.focus();
    return () => { body.overflow = ''; back?.focus(); };
  }, [open]);
  // on a narrow screen the chosen category may stand outside the row: bring it in, moving the row only
  const row = useRef<HTMLElement>(null), kind = lead ? state[lead.key] ?? '' : '';
  useEffect(() => { const el = row.current, on = el?.querySelector<HTMLElement>('[aria-current]'); if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [kind]);
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
    if (e.key !== 'Tab') return;
    const f = [...panel.current!.querySelectorAll<HTMLElement>('button, input, select, a[href]')].filter((x) => x.offsetParent), first = f[0], last = f.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  // a typed value applies when it is done: Enter, or leaving the field
  const typed = (key: string) => ({ name: key, defaultValue: state[key] ?? '', key: `${key}:${state[key] ?? ''}`, onBlur: (e: FocusEvent<HTMLInputElement>) => { const v = e.target.value.trim(); if (v !== (state[key] ?? '')) set({ [key]: v }); } });
  const named = (o: Choice) => <>{o.label}{o.n !== undefined && <span className="bw__n">{o.n.toLocaleString('en-CA')}</span>}</>;

  const field = (f: Filter) => {
    const untold = 'untold' in f && f.untold ? (isOn(f, state)
      ? <label className="bw__tick bw__untold"><input type="checkbox" name={OPEN} value={f.key} checked={chosen(state, OPEN).includes(f.key)} onChange={() => go(toggle(state, OPEN, f.key))} /><span>{untoldLine(f.untold, true)}</span></label>
      : <p className="bw__hint">{untoldLine(f.untold, false)}</p>) : null;
    if (f.kind === 'one') return (
      <label className="bw__field" key={f.key}><span className="bw__label">{f.label}</span>
        <select name={f.key} value={state[f.key] ?? ''} onChange={(e) => go(choose(f, state, e.target.value))}><option value="">{f.any}</option>{live(f.options, chosen(state, f.key)).map((o) => <option key={o.value} value={o.value}>{o.label}{o.n !== undefined ? ` (${o.n.toLocaleString('en-CA')})` : ''}</option>)}</select>{untold}</label>);
    if (f.kind === 'many') {
      const on = chosen(state, f.key), shown = live(f.options, on), whole = all.includes(f.key);
      if (!shown.length) return null;
      return (<fieldset className="bw__field" key={f.key}><legend className="bw__label">{f.label}</legend>
        {shown.map((o, i) => <label className="bw__tick" key={o.value} hidden={!whole && i >= SHOWN && !on.includes(o.value)}><input type="checkbox" name={f.key} value={o.value} checked={on.includes(o.value)} onChange={() => go(toggle(state, f.key, o.value))} /><span>{named(o)}</span></label>)}
        {shown.length > SHOWN && <button type="button" className="bw__more" aria-expanded={whole} onClick={() => setAll(whole ? all.filter((k) => k !== f.key) : [...all, f.key])}>{whole ? 'Show fewer' : `Show all ${shown.length}`}</button>}{untold}</fieldset>);
    }
    if (f.kind === 'flag') return <label className="bw__tick bw__field" key={f.key}><input type="checkbox" name={f.key} value="1" checked={state[f.key] === '1'} onChange={() => set({ [f.key]: state[f.key] === '1' ? '' : '1' })} /><span>{f.label}{f.n !== undefined && <span className="bw__n">{f.n.toLocaleString('en-CA')}</span>}</span></label>;
    if (f.kind === 'text') return <label className="bw__field" key={f.key}><span className="bw__label">{f.label}</span><input type="search" maxLength={80} {...typed(f.key)} /></label>;
    const dates = f.kind === 'dates';
    return (<fieldset className="bw__field" key={f.key}><legend className="bw__label">{f.label}</legend><div className={`bw__two${dates ? ' bw__two--dates' : ''}`}>{f.keys.map((k, i) => { const { key, ...p } = typed(k); return (
      <label key={key}><span className="bw__small">{f.labels[i]}</span>{dates
        ? <input type="date" min={i ? state[f.keys[0]] || f.min : f.min} name={k} defaultValue={state[k] ?? ''} suppressHydrationWarning onChange={(e) => { const v = e.target.value; if (!v || /^20\d\d-/.test(v)) set(i === 0 && v && (state[f.keys[1]] ?? '') <= v ? { [k]: v, [f.keys[1]]: '' } : { [k]: v }); }} />
        : <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={6} {...p} />}</label>); })}</div>{f.hint && <p className="bw__hint">{f.hint}</p>}{untold}</fieldset>);
  };

  return (
    <div className="bw" data-busy={busy || undefined} data-testid="browse">
      {lead && <nav ref={row} className="bw__lead" aria-label={lead.label}>{[{ value: '', label: lead.any } as Choice, ...leads].map((o) => <Link key={o.value} href={hrefOf(path, choose(lead, state, o.value))} scroll={false} prefetch={false} className="bw__chip" aria-current={(state[lead.key] ?? '') === o.value ? 'true' : undefined}>{named(o)}</Link>)}</nav>}
      <div className="bw__body">
        <div className="bw__panel" ref={panel} data-open={open || undefined} {...(open ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Filters' } : {})} onKeyDown={keys}>
          <form action={path} onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }} role="search" aria-label="Filters">
            <div className="bw__top"><h2>Filters</h2><button type="button" className="bw__close" onClick={() => setOpen(false)}>Close</button></div>
            {lead && state[lead.key] && <input type="hidden" name={lead.key} value={state[lead.key]} />}
            {state.sort && <input type="hidden" name="sort" value={state.sort} />}
            {rest.map(field)}
            <noscript><button type="submit">Search</button></noscript>
          </form>
          <div className="bw__foot">{used.length > 0 && <Link href={hrefOf(path, lead && state[lead.key] ? change(cleared(state), { [lead.key]: state[lead.key] }) : cleared(state))} scroll={false} className="bw__clear">Clear filters</Link>}
            <button type="button" className="bw__show" onClick={() => setOpen(false)}>{busy ? 'Looking' : `Show ${count(total, noun)}`}</button></div>
        </div>
        <div className="bw__list">
          <div className="bw__bar">
            <p role="status" data-testid="result-count"><strong>{busy ? 'Looking' : count(total, noun)}</strong>{note && !busy ? <span className="bw__note"> {note}</span> : null}</p>
            <button type="button" ref={button} className="bw__open" aria-haspopup="dialog" onClick={() => setOpen(true)}>Filters{used.length ? ` (${used.length})` : ''}</button>
            <label className="bw__sort"><span>Order</span><select value={state.sort ?? ''} onChange={(e) => set({ sort: e.target.value })}>{sorts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          </div>
          {used.length > 0 && <ul className="bw__used" aria-label="Filters in use">{used.map((u) => <li key={u.id}><Link href={hrefOf(path, u.next)} scroll={false} prefetch={false} aria-label={`Remove ${u.label}`}>{u.label}<span aria-hidden="true"> ×</span></Link></li>)}</ul>}
          {children}
          {pages > 1 && <nav className="bw__pages" aria-label="Pages">{page > 1 && <Link rel="prev" href={hrefOf(path, change(state, { page: String(page - 1) }))}>Previous</Link>}
            {pageList(page, pages).map((n, i) => (n ? <Link key={n} href={hrefOf(path, change(state, { page: String(n) }))} aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`}>{n}</Link> : <span key={`gap${i}`} aria-hidden="true">…</span>))}
            {page < pages && <Link rel="next" href={hrefOf(path, change(state, { page: String(page + 1) }))}>Next</Link>}</nav>}
        </div>
      </div>
    </div>
  );
}
