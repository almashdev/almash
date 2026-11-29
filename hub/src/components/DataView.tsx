import type { ReactNode } from 'react';
import { Kv, Table, fmt, label, type Col } from './ui';

// Any answer of a business's door read, shown plainly: a list of records becomes a table (cards on a phone), an object
// becomes its fields and its lists. A record with a url opens that record in the business's own portal (SSO, no second
// sign-in). Contact details are never in these reads (the business's door masks them for the hub as for its portal).
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const scalar = (v: unknown) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const HIDE = /^(id|.*_id|url|path|token|hash|secret.*)$/;

function cols(rows: Rec[], base: string): Array<Col<Rec>> {
  const keys: string[] = [];
  for (const r of rows.slice(0, 20)) for (const [k, v] of Object.entries(r)) if (!keys.includes(k) && scalar(v) && !HIDE.test(k)) keys.push(k);
  const out: Array<Col<Rec>> = keys.slice(0, 8).map((k) => ({ key: k, label: label(k), num: /_cents$|count|total|^n$/.test(k),
    render: (r: Rec) => (/_cents$/.test(k) && typeof r[k] === 'number' ? `$${((r[k] as number) / 100).toFixed(2)}` : fmt(r[k])) }));
  if (rows.some((r) => typeof r.url === 'string' || typeof r.path === 'string')) {
    out.push({ key: '_open', label: '', render: (r: Rec) => {
      const u = String(r.url ?? r.path ?? '');
      const href = /^\/[^/]/.test(u) ? `${base}${u}` : u.startsWith(base) ? u : null;
      return href ? <a href={href} target="_blank" rel="noreferrer">Open</a> : null;
    } });
  }
  return out;
}

export function DataView({ data, base, depth = 0 }: { data: unknown; base: string; depth?: number }): ReactNode {
  if (Array.isArray(data)) {
    if (!data.length) return <p className="h-empty">Nothing here.</p>;
    if (data.every(isRec)) return <Table cols={cols(data, base)} rows={data.slice(0, 200)} rowKey={(r, i) => String(r.id ?? i)} />;
    return <p>{data.slice(0, 50).map((x) => String(x)).join(', ')}</p>;
  }
  if (!isRec(data)) return <p>{fmt(data)}</p>;
  const plain = Object.entries(data).filter(([k, v]) => scalar(v) && !HIDE.test(k));
  const nested = Object.entries(data).filter(([, v]) => !scalar(v) && v !== undefined);
  return (
    <div className="stack">
      {plain.length > 0 && <Kv rows={plain.map(([k, v]) => [label(k).replace(/^./, (c) => c.toUpperCase()), fmt(v)])} />}
      {depth < 2 && nested.map(([k, v]) => (
        <section key={k} className="stack"><h3 className="small muted">{label(k).replace(/^./, (c) => c.toUpperCase())}</h3><DataView data={v} base={base} depth={depth + 1} /></section>
      ))}
    </div>
  );
}
