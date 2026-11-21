// The rows a card shows (pure, so it is unit tested): scalars only, at most 30, money in cents shown as dollars.
const HIDE = new Set(['brand', 'as_of', 'schema', 'asof']);
const label = (k: string) => k.replace(/_cents/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const money = (c: number) => (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The rows to show from whatever a brand answered: scalars only, at most 30, money in cents shown as dollars. */
export function cardRows(data: unknown): Array<[string, string]> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const out: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (HIDE.has(k) || !/^[a-z][a-z0-9_]{0,40}$/.test(k) || out.length >= 30) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out.push([label(k), /_cents(_|$)/.test(k) ? money(v) : String(v)]);
    else if (typeof v === 'boolean') out.push([label(k), v ? 'yes' : 'no']);
    else if (typeof v === 'string' && v.length <= 80 && !/[<>]/.test(v)) out.push([label(k), v]);
  }
  return out;
}

