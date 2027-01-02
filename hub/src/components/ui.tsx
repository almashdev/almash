import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { sortFields, sortOptions, valuesOf, type SortKey } from '@/lib/ui/sort';
import { SortedBody, SortSelect } from './SortTable';
import { ActiveFilter } from './ActiveFilter';
import { ago, cents, when } from '@/lib/ui/format';

// The portal's server-rendered pieces: dense tables (cards on a phone), tabs, tiles, badges, page heads. The shared
// admin-shell pattern, with the hub's own tokens (src/app/hub.css).
export type Col<T> = { key: string; label: string; num?: boolean; render?: (r: T) => ReactNode; className?: string };

export function Table<T extends Record<string, unknown>>({ cols, rows, empty = 'Nothing here.', caption, rowKey, testId, defaultSort, givenSort, sort = true }: {
  cols: Array<Col<T>>; rows: T[]; empty?: string; caption?: string; rowKey?: (r: T, i: number) => string; testId?: string;
  /** the sort a list opens in when the address has none; otherwise the order the page gave */
  defaultSort?: SortKey;
  /** the name of the order the page gave, offered first in the sort control: for a list that opens in it */
  givenSort?: string;
  /** false for a list whose order is its meaning (urgency, a ranking) */
  sort?: boolean;
}) {
  if (!rows.length) return <p className="h-empty" data-testid={testId ? `${testId}-empty` : undefined}>{empty}</p>;
  const fields = sort && rows.length > 1 ? sortFields(rows) : null;
  const options = fields ? sortOptions(fields) : [];
  // a cell with nothing in it leaves the phone card (is-empty); on a wide table the column keeps it
  const cells = (r: T) => cols.map((c) => {
    const v = c.render ? c.render(r) : blank(r[c.key]) ? null : fmt(r[c.key]);
    return <td key={c.key} data-label={c.label} className={[c.num ? 'num' : '', blank(v) ? 'is-empty' : '', c.className ?? ''].filter(Boolean).join(' ') || undefined}>{v}</td>;
  });
  const items = options.length && fields ? rows.map((r, i) => ({ k: rowKey ? rowKey(r, i) : String(r.id ?? i), v: valuesOf(r, fields), node: <tr>{cells(r)}</tr> })) : null;
  return (
    <>
      {items && <div className="h-sortbar"><SortSelect options={options} def={defaultSort ?? null} given={givenSort} /></div>}
      <div className="h-scroll" tabIndex={0} role="region" aria-label={caption ?? 'Table'}>
        <table className="h-table" data-testid={testId}>
          {caption && <caption className="vh">{caption}</caption>}
          <thead><tr>{cols.map((c) => <th key={c.key} scope="col" className={c.num ? 'num' : undefined}>{c.label}</th>)}</tr></thead>
          {items ? <SortedBody items={items} def={defaultSort ?? null} /> : <tbody>{rows.map((r, i) => <tr key={rowKey ? rowKey(r, i) : String(r.id ?? i)}>{cells(r)}</tr>)}</tbody>}
        </table>
      </div>
    </>
  );
}

const blank = (v: unknown) => v === null || v === undefined || v === '' || v === false;

export function fmt(v: unknown): ReactNode {
  if (v === null || v === undefined || v === '') return <span className="muted">none</span>;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return when(v);
  if (Array.isArray(v)) return v.join(', ') || <span className="muted">none</span>;
  if (typeof v === 'object') return <span className="mono">{JSON.stringify(v)}</span>;
  return String(v);
}

export { ago, cents, when };
export const label = (s: unknown) => (typeof s === 'string' ? s.replace(/_/g, ' ') : '');
/** The same, for a cell of its own: with a capital. */
export const Label = (s: unknown) => label(s).replace(/^./, (c) => c.toUpperCase());

const TONE: Record<string, string> = {
  urgent: 'b-red', warn: 'b-amber', info: 'b-grey', open: 'b-wait', snoozed: 'b-grey', done: 'b-light',
  active: 'b-dark', invited: 'b-amber', suspended: 'b-red', ended: 'b-light', live: 'b-dark', setup: 'b-amber', paused: 'b-light',
  applied: 'b-wait', screen: 'b-wait', interview: 'b-amber', offer: 'b-amber', hired: 'b-dark', declined: 'b-light', withdrawn: 'b-light',
  new: 'b-wait', waiting: 'b-amber', cancelled: 'b-light'
};
export function Badge({ s, children }: { s: string; children?: ReactNode }) {
  const text = label(s);
  return <span className={`h-b ${TONE[s] ?? ''}`} data-status={s}>{children ?? text.charAt(0).toUpperCase() + text.slice(1)}</span>;
}

export function Tabs({ items, current, label: aria = 'Sections' }: { items: Array<[string, string, number?]>; current: string; label?: string }) {
  return (
    <nav className="h-tabs" aria-label={aria}>
      {items.map(([href, text, n]) => <Link prefetch={false} scroll={false} key={href} href={href} aria-current={href === current ? 'page' : undefined}>{text}{n ? <span className="h-count">{n}</span> : null}</Link>)}
    </nav>
  );
}

export function Tiles({ items }: { items: Array<{ k: string; v: ReactNode; sub?: ReactNode; href?: string; warn?: boolean }> }) {
  return (
    <div className={`h-tiles${items.length === 3 ? ' h-tiles--3' : ''}`}>
      {items.map((i) => {
        const body = <><span className="h-tile__k">{i.k}</span><b className="h-tile__v">{i.v}</b>{i.sub ? <span className="h-tile__s">{i.sub}</span> : null}</>;
        return i.href
          ? <Link prefetch={false} key={i.k} href={i.href} className={`h-tile${i.warn ? ' is-warn' : ''}`}>{body}</Link>
          : <div key={i.k} className={`h-tile${i.warn ? ' is-warn' : ''}`}>{body}</div>;
      })}
    </div>
  );
}

export function Card({ title, children, aside, id, testId, tone }: { title: ReactNode; children: ReactNode; aside?: ReactNode; id?: string; testId?: string; tone?: 'warn' }) {
  const hid = id ?? (typeof title === 'string' ? `c-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <section className={`h-card${tone === 'warn' ? ' h-card--warn' : ''}`} aria-labelledby={hid} data-testid={testId}>
      <div className="h-card__head"><h2 id={hid}>{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

/** The page header: title, what the page is for in one line, then the page's actions. */
export function PageHead({ title, purpose, children }: { title: ReactNode; purpose?: ReactNode; children?: ReactNode }) {
  return (
    <header className="h-head">
      <div><h1>{title}</h1>{purpose && <p className="muted small">{purpose}</p>}</div>
      {children && <div className="h-head__actions">{children}</div>}
    </header>
  );
}

export function Kv({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <dl className="h-kv">{rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Details behind a tap: the page stays short, everything is still one tap away. */
export function More({ label: text, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return <details className="h-more" data-testid={testId}><summary>{text}</summary><div className="h-more__body">{children}</div></details>;
}

/** A business's name with its own colour dot, so a mixed list reads at a glance (the name always stays: colour is never alone). */
export function Biz({ slug, name }: { slug: string; name: string }) {
  return <span className="h-biz" data-biz={slug}>{name}</span>;
}

/** Filter links that keep the rest of the query string. */
export function Filters({ base, name, value, options, sp }: { base: string; name: string; value: string; options: Array<[string, ReactNode]>; sp?: Record<string, string | undefined> }) {
  const href = (v: string) => {
    const q = new URLSearchParams(Object.entries(sp ?? {}).filter(([k, x]) => k !== name && x) as Array<[string, string]>);
    if (v) q.set(name, v);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <nav className="h-filters" aria-label={`Filter by ${name.replace(/_/g, ' ')}`}>
      {options.map(([v, l]) => <Link prefetch={false} scroll={false} key={v || 'all'} href={href(v)} aria-current={value === v ? 'page' : undefined}>{l}</Link>)}
      <Suspense fallback={null}><ActiveFilter /></Suspense>
    </nav>
  );
}

export function Search({ action, value, placeholder = 'Search', name = 'q' }: { action: string; value?: string; placeholder?: string; name?: string }) {
  return (
    <form className="h-search" action={action} role="search">
      <label className="vh" htmlFor="h-q">{placeholder}</label>
      <input className="input" id="h-q" name={name} type="search" defaultValue={value} placeholder={placeholder} minLength={3} />
      <button className="btn btn--ghost btn--sm" type="submit">Search</button>
    </form>
  );
}

/** A business's freshness on Today: "updated N seconds ago", or the amber "not updating" chip (never an error page). */
export function Freshness({ syncedAt, notUpdating, never }: { syncedAt: string | null; notUpdating: boolean; never?: boolean }) {
  if (never || !syncedAt) return <span className="h-chip h-chip--amber">Not synced yet</span>;
  if (notUpdating) return <span className="h-chip h-chip--amber" title={`Last update ${when(syncedAt)}`}>Not updating, last {ago(syncedAt)} ago</span>;
  return <span className="h-chip">Updated {ago(syncedAt)} ago</span>;
}

/** One business's address, opened through SSO (the business's /staff starts the flow). */
export const portalLink = (publicUrl: string, path = '/staff') => `${publicUrl}${path}`;
