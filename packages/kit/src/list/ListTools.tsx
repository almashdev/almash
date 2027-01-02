'use client';
import { cloneElement, createContext, Fragment, isValidElement, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { LIST_SORT_LABEL, pickItems, rowAsked, rowOf, type ListData, type ListItem, type ListSort, type SavedSorts } from './model.ts';

// Find, filter and sort above a staff list. <ListTools> holds the choice and draws the bar, <ListRows/> stands where the rows go
// (inside the business's own <tbody> or <ul>). The sort is kept per person on the server (SortPrefs in the staff layout), the
// filters on this device. What was typed is kept nowhere and nothing goes into the address: it can be a customer's name.
const FOLD = 50;
const Rows = createContext<{ rows: ListItem[]; away: ListItem[] } | null>(null);
const Prefs = createContext<{ saved: SavedSorts; keep: (list: string, sort: ListSort) => void } | null>(null);

/** Around the staff pages: `saved` is savedSorts(app.list_sorts(<person>)), read by the layout. */
export function SortPrefs({ saved, endpoint = '/api/list-sort', children }: { saved: SavedSorts; endpoint?: string; children: ReactNode }) {
  const [mine, setMine] = useState<SavedSorts>({});
  const value = useMemo(() => ({
    saved: { ...saved, ...mine },
    keep: (list: string, sort: ListSort) => {
      setMine((m) => ({ ...m, [list]: sort }));
      void fetch(endpoint, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list, sort }) }).catch(() => undefined);
    }
  }), [saved, mine, endpoint]);
  return <Prefs.Provider value={value}><RowAsked />{children}</Prefs.Provider>;
}

const mark = (row: HTMLElement) => {
  if (document.querySelector('[data-row-on]')) return; // the same row in two lists: the first one is where it is worked on
  for (let d = row.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  row.setAttribute('data-row-on', '');
  row.scrollIntoView({ block: 'center' });
};
const unmark = () => document.querySelectorAll('[data-row-on]').forEach((r) => r.removeAttribute('data-row-on'));
/** The line above the lists when an alert named a row (?on=<id>): the row is marked and in view, or, once the page is there and no
 *  list holds it, people read why. A page without ListTools puts data-row="<id>" on its rows; a layout without SortPrefs (a
 *  customer's portal) renders this itself. */
export function RowAsked() {
  const id = rowAsked(useSearchParams()?.toString() ?? '');
  const [gone, setGone] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return undefined;
    let tries = 0;
    const look = () => {
      const own = [...document.querySelectorAll<HTMLElement>('[data-row]')].find((r) => r.dataset.row === id);
      if (own) mark(own);
      if (own || document.querySelector('[data-row-on]')) { setGone(null); clearInterval(timer); return; }
      tries += 1;
      if (tries === 6) setGone(id); // a slow page may still bring it, so it goes on looking
      if (tries > 60) clearInterval(timer);
    };
    const timer = setInterval(look, 500);
    look();
    return () => { clearInterval(timer); unmark(); };
  }, [id]);
  return id && gone === id ? <p className="lt__gone" role="status" data-testid="row-gone">What this alert was about is no longer in the list below: it was finished or changed since.</p> : null;
}

const KEY = 'lf:';
const listeners = new Set<() => void>();
const listen = (f: () => void) => { listeners.add(f); window.addEventListener('storage', f); return () => { listeners.delete(f); window.removeEventListener('storage', f); }; };
// kept here too, so a browser that blocks storage still filters
const memory = new Map<string, string>();
const readKept = (id: string): string => { try { return localStorage.getItem(KEY + id) ?? memory.get(id) ?? ''; } catch { return memory.get(id) ?? ''; } };
const keep = (id: string, v: Record<string, string>) => {
  const s = Object.keys(v).length ? JSON.stringify(v) : '';
  memory.set(id, s);
  try { if (s) localStorage.setItem(KEY + id, s); else localStorage.removeItem(KEY + id); } catch { /* storage blocked */ }
  listeners.forEach((f) => f());
};
const parse = (s: string): Record<string, string> => {
  try { const v = JSON.parse(s || '{}') as unknown; return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}; } catch { return {}; }
};

export function ListTools({ data, children }: { data: ListData; children: ReactNode }) {
  const { id, items, filters, sorts, def, find, cap, capGuess } = data;
  const tools = data.tools && (find || filters.length > 0 || sorts.length > 1);
  const prefs = useContext(Prefs);
  const uid = useId();
  const [q, setQ] = useState('');
  // words typed while the page was still loading (a slow phone) filter too
  const typed = useRef<HTMLInputElement>(null);
  useEffect(() => { if (typed.current?.value) setQ(typed.current.value); }, []);
  const [here, setHere] = useState<ListSort | null>(null);
  const [open, setOpen] = useState(false);
  const kept = useSyncExternalStore(listen, () => readKept(id), () => '');
  const picked = useMemo(() => Object.fromEntries(Object.entries(parse(kept)).filter(([n, v]) => filters.some((f) => f.name === n && f.options.includes(v)))), [kept, filters]);
  const ask = here ?? prefs?.saved[id];
  const sort = ask && sorts.includes(ask) ? ask : def;
  const found = useMemo(() => (tools ? pickItems(data, q, picked, sort) : items), [data, tools, items, q, picked, sort]);
  const narrowed = tools && (q.trim() !== '' || Object.keys(picked).length > 0);
  // the row an alert is about comes first, whatever the filters kept on this device say
  const asked = rowAsked(useSearchParams()?.toString() ?? '');
  const on = useMemo(() => rowOf(items, asked), [items, asked]);
  const fold = tools && !open && found.length > FOLD + 10 ? found.slice(0, FOLD) : found;
  const rows = useMemo(() => (on ? [on, ...fold.filter((i) => i !== on)] : fold), [on, fold]);
  // a row with a form in it is only hidden, so what was typed there is still in it when the row comes back
  const shown = useMemo(() => { const on = new Set(rows); return { rows, away: items.filter((i) => i.stay && !on.has(i)) }; }, [rows, items]);
  // Show more goes away when it is pressed: the keyboard goes on at the first row it brought
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) box.current?.querySelectorAll<HTMLElement>('tbody > tr, ul > li, ol > li')[FOLD]?.querySelector<HTMLElement>('a[href], button, summary, input, select')?.focus(); }, [open]);
  // a link to one row (#id) that is folded away opens the list
  useEffect(() => { const to = window.location.hash.slice(1); if (to && !document.getElementById(to)) setOpen(true); }, []);
  useEffect(() => { const row = on && box.current?.querySelector<HTMLElement>('tbody > tr, ul > li, ol > li'); if (row) mark(row); }, [on]);
  const clear = () => { setQ(''); keep(id, {}); };
  const pick = (name: string, v: string) => { const next = { ...picked }; if (v) next[name] = v; else delete next[name]; keep(id, next); };
  const count = (at: number, v: string) => items.reduce((n, i) => n + (i.f[at] === v ? 1 : 0), 0);
  return (
    <div className="lt" data-list={id} ref={box}>
      {tools && (
        <div className="lt__bar" role="search" aria-label="This list">
          {find && <label className="lt__find" htmlFor={`${uid}q`}><span className="lt__sr">Find in this list</span>
            <input ref={typed} id={`${uid}q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in this list" maxLength={60} autoComplete="off" data-testid="list-find" /></label>}
          {filters.map((f, at) => (
            <label key={f.name} className="lt__pick" data-on={picked[f.name] ? '' : undefined}><span className="lt__sr">{f.name}</span>
              <select value={picked[f.name] ?? ''} onChange={(e) => pick(f.name, e.target.value)} data-testid="list-filter">
                <option value="">{f.name}: all</option>
                {f.options.map((v) => <option key={v} value={v}>{v} ({count(at, v)})</option>)}
              </select></label>))}
          {sorts.length > 1 && (
            <label className="lt__pick"><span className="lt__sr">Sort</span>
              <select value={sort} onChange={(e) => { const s = e.target.value as ListSort; setHere(s); prefs?.keep(id, s); }} data-testid="list-sort">
                {sorts.map((s) => <option key={s} value={s}>{LIST_SORT_LABEL[s]}</option>)}
              </select></label>)}
          <p className="lt__n" role="status" data-testid="list-count">
            {narrowed ? (found.length ? `${found.length} of ${items.length}` : 'Nothing matches') : cap ? (capGuess ? `${items.length} loaded, there may be more` : `The first ${items.length} are loaded`) : `${items.length} in this list`}
            {narrowed && cap ? (capGuess ? ' loaded, there may be more' : `. Only the first ${items.length} are loaded`) : ''}
            {narrowed && <button type="button" className="lt__link" onClick={clear} data-testid="list-clear">Show all</button>}
          </p>
        </div>)}
      <Rows.Provider value={shown}>{children}</Rows.Provider>
      {fold.length < found.length && <p className="lt__more"><button type="button" className="lt__link" onClick={() => setOpen(true)} data-testid="list-more">Show {found.length - fold.length} more</button></p>}
    </div>
  );
}

/** The rows, where the business's table or list has them. */
export function ListRows() {
  const r = useContext(Rows);
  if (!r) return null;
  return <>{[...r.rows.map((i) => <Fragment key={i.k}>{i.node}</Fragment>),
    ...r.away.map((i) => (isValidElement(i.node) ? <Fragment key={i.k}>{cloneElement(i.node as ReactElement<{ hidden?: boolean }>, { hidden: true })}</Fragment> : null))]}</>;
}
