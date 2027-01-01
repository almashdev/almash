import Link from './Link.tsx';
import type { ReactNode } from 'react';
import { money, when } from './format.ts';
import { sortFields, sortOptions, valuesOf, type SortKey } from '../sort/sort.ts';
import { SortedBody, SortSelect } from './SortTable.tsx';

// The staff portal's server-rendered pieces: dense tables, tabs, tiles, badges. Same tokens (tokens.css, ui-kit.css) for
// the public site and every portal; money and times exactly as the database stored them.
export type Col<T> = { key: string; label: string; num?: boolean; render?: (r: T) => ReactNode; className?: string };

export function Table<T extends Record<string, unknown>>({ cols, rows, empty = 'Nothing here yet.', caption, rowKey, testId, defaultSort, sort = true }: {
  cols: Array<Col<T>>; rows: T[]; empty?: string; caption?: string; rowKey?: (r: T, i: number) => string; testId?: string;
  /** r43: the sort a list opens in when the address has none (people lists: 'newest'); otherwise the order the page gave */
  defaultSort?: SortKey;
  /** r43: false for a list whose order is its meaning (a ranking, a schedule) */
  sort?: boolean;
}) {
  if (!rows.length) return <p className="adm-empty" data-testid={testId ? `${testId}-empty` : undefined}>{empty}</p>;
  // r43: Newest first / Oldest first / Recently active / A to Z, for every list that has a date to order by, in ?sort=
  const fields = sort && rows.length > 1 ? sortFields(rows) : null;
  const options = fields ? sortOptions(fields) : [];
  const items = options.length && fields ? rows.map((r, i) => ({ k: rowKey ? rowKey(r, i) : String(r.id ?? i), v: valuesOf(r, fields), node: (
    <tr role="row">
      {cols.map((c) => <td key={c.key} role="cell" data-label={c.label} className={[c.num ? 'num' : '', c.className ?? ''].join(' ').trim() || undefined}>{c.render ? c.render(r) : fmt(r[c.key])}</td>)}
    </tr>) })) : null;
  return (
    <>
    {items && <div className="adm-sortbar"><SortSelect options={options} def={defaultSort ?? null} /></div>}
    <div className="table-scroll adm-scroll" tabIndex={0} role="region" aria-label={caption ?? 'Table'}>
      {/* on a phone each row is a card with its column names (admin.css, .adm-table--cards); the roles keep it a table */}
      <table className="adm-table adm-table--dense adm-table--cards" role="table" data-testid={testId}>
        {caption && <caption className="vh">{caption}</caption>}
        <thead role="rowgroup"><tr role="row">{cols.map((c) => <th key={c.key} role="columnheader" scope="col" className={c.num ? 'num' : undefined}>{c.label}</th>)}</tr></thead>
        {items ? <SortedBody items={items} def={defaultSort ?? null} /> : <tbody role="rowgroup">{rows.map((r, i) => (
          <tr key={rowKey ? rowKey(r, i) : String(r.id ?? i)} role="row">
            {cols.map((c) => <td key={c.key} role="cell" data-label={c.label} className={[c.num ? 'num' : '', c.className ?? ''].join(' ').trim() || undefined}>{c.render ? c.render(r) : fmt(r[c.key])}</td>)}
          </tr>))}
        </tbody>}
      </table>
    </div>
    </>
  );
}

export function fmt(v: unknown): ReactNode {
  if (v === null || v === undefined || v === '') return <span className="muted">none</span>;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return when(v);
  if (typeof v === 'object') return <span className="pt-mono">{JSON.stringify(v)}</span>;
  return String(v);
}

export const $ = (c: unknown) => (c === null || c === undefined ? '' : money(Number(c), { cents: true }));
export const t = (iso: unknown) => (typeof iso === 'string' ? when(iso) : '');
export const d = (iso: unknown) => (typeof iso === 'string' ? when(iso.length === 10 ? `${iso}T12:00:00Z` : iso, false) : '');
export const label = (s: unknown) => (typeof s === 'string' ? s.replace(/_/g, ' ') : '');
/** 0324: waits in one humane format everywhere ("6 days", "3 h", "12 min") */
export { waitWords as ago } from './wait-words.ts';

/** Status words to badge tones. Generic defaults; a business adds its own with registerTones(). */
const TONE: Record<string, string> = {
  new: 'adm-b--wait', open: 'adm-b--wait', draft: 'adm-b--wait', requested: 'adm-b--wait',
  pending: 'adm-b--amber', pending_approval: 'adm-b--amber', sent: 'adm-b--amber', needs_review: 'adm-b--amber', waiting: 'adm-b--amber',
  active: 'adm-b--dark', confirmed: 'adm-b--dark', paid: 'adm-b--dark', approved: 'adm-b--dark', succeeded: 'adm-b--dark', published: 'adm-b--dark',
  failed: 'adm-b--red', refused: 'adm-b--red', overdue: 'adm-b--red', urgent: 'adm-b--red',
  returned: 'adm-b--grey',
  done: 'adm-b--light', closed: 'adm-b--light', cancelled: 'adm-b--light', expired: 'adm-b--light', declined: 'adm-b--light', hidden: 'adm-b--light'
};
export function registerTones(more: Record<string, string>) { Object.assign(TONE, more); }
export function Badge({ s, children }: { s: string; children?: ReactNode }) {
  const text = label(s);
  return <span className={`adm-b ${TONE[s] ?? ''}`} data-status={s}>{children ?? (text.charAt(0).toUpperCase() + text.slice(1))}</span>;
}

export function Tabs({ items, current, label: aria = 'Sections' }: { items: Array<[string, string, number?]>; current: string; label?: string }) {
  return (
    <nav className="adm-tabs" aria-label={aria}>
      {items.map(([href, text, n]) => (
        <Link prefetch={false} scroll={false} key={href} href={href} aria-current={href === current ? 'page' : undefined}>{text}{n ? <span className="pt__count">{n}</span> : null}</Link>
      ))}
    </nav>
  );
}

export function Tiles({ items }: { items: Array<{ k: string; v: ReactNode; sub?: ReactNode; href?: string; warn?: boolean }> }) {
  return (
    <div className="adm-tiles">
      {items.map((i) => {
        const body = <><span className="adm-tile__k">{i.k}</span><b className="adm-tile__v">{i.v}</b>{i.sub ? <span className="adm-tile__s">{i.sub}</span> : null}</>;
        return i.href ? <Link prefetch={false} key={i.k} href={i.href} className={`adm-tile${i.warn ? ' is-warn' : ''}`}>{body}</Link> : <div key={i.k} className={`adm-tile${i.warn ? ' is-warn' : ''}`}>{body}</div>;
      })}
    </div>
  );
}

export function Card({ title, children, aside, id, testId, tone }: { title: ReactNode; children: ReactNode; aside?: ReactNode; id?: string; testId?: string; tone?: 'next' | 'warn' }) {
  const hid = id ?? (typeof title === 'string' ? `c-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <section className={`pt-card adm-card${tone === 'next' ? ' pt-card--next' : tone === 'warn' ? ' adm-card--warn' : ''}`} aria-labelledby={hid} data-testid={testId}>
      <div className="pt-card__head"><h2 className="d4" id={hid}>{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

/** The page header: kicker, title, what the page is for in one line (purpose), then the page's actions. */
export function PageHead({ title, kicker, purpose, children }: { title: ReactNode; kicker?: ReactNode; purpose?: ReactNode; children?: ReactNode }) {
  return (
    <header className="adm-head">
      <div className="adm-head__text">{kicker && <p className="pt-kicker">{kicker}</p>}<h1 className="d3">{title}</h1>{purpose && <p className="small muted adm-head__purpose">{purpose}</p>}</div>
      {children && <div className="adm-head__actions">{children}</div>}
    </header>
  );
}

export function Kv({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <dl className="pt-dl adm-kv">{rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Filter links that keep the rest of the query string. */
export function Filters({ base, name, value, options, sp }: { base: string; name: string; value: string; options: Array<[string, string]>; sp?: Record<string, string | undefined> }) {
  const href = (v: string) => {
    // a base may carry its own query (?tab=...): merged, never appended as a second "?" (the hiring filters, 0173)
    const [path = base, own = ''] = base.split('?');
    const q = new URLSearchParams(Object.entries(sp ?? {}).filter(([k, x]) => k !== name && x) as Array<[string, string]>);
    for (const [k, x] of new URLSearchParams(own)) q.set(k, x);
    if (v) q.set(name, v);
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <nav className="adm-filters" aria-label={`Filter by ${name.replace(/_/g, ' ')}`}>
      {options.map(([v, l]) => <Link prefetch={false} scroll={false} key={v || 'all'} href={href(v)} aria-current={value === v ? 'page' : undefined}>{l}</Link>)}
    </nav>
  );
}

export function Search({ action, value, placeholder = 'Search' }: { action: string; value?: string; placeholder?: string }) {
  return (
    // an action with its own query (a merged page's tab, r27) keeps it: a GET form drops the action's query
    <form className="adm-search" action={action.split('?')[0]} role="search">
      {[...new URLSearchParams(action.split('?')[1] ?? '')].map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="vh" htmlFor="adm-q">{placeholder}</label>
      <input className="input" id="adm-q" name="q" type="search" defaultValue={value} placeholder={placeholder} data-shortcut="/" />
      <button className="btn btn--ghost btn--sm" type="submit">Search</button>
    </form>
  );
}

/** Filters past the first row, folded (portal cleanup, October 23, 2026): open by itself when one of them is in use. */
export function MoreFilters({ active, children, label: text = 'More filters' }: { active: boolean; children: ReactNode; label?: string }) {
  return <details className="adm-morefilters" open={active} data-testid="more-filters"><summary>{text}{active ? ' (in use)' : ''}</summary><div>{children}</div></details>;
}
