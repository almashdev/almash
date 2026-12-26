// Documents to sign (sql/sign-docs.sql.tmpl): what the editor, the signer's page, the server and the tests share. Pure. A place
// is a box in parts of its page from the top left (x, y, w, h between 0 and 1), so it does not depend on how large the page is
// drawn. `n` is the number of the signer who fills it in, from 0; a place without it belongs to the first.
export type Kind = 'signature' | 'initials' | 'name' | 'date' | 'text' | 'check';
export type Who = 'signer' | 'us';
export interface Field { id: string; kind: Kind; who: Who; n?: number; page: number; x: number; y: number; w: number; h: number; label?: string; value?: string; required?: boolean }
export type State = 'draft' | 'sent' | 'opened' | 'part' | 'signed' | 'withdrawn' | 'expired';
export interface SignerIn { name: string; email: string; party_kind: string; party_id: string }
export interface SignerRow {
  id: string; place: number; name: string; email: string; party_kind: string; party_id: string | null; opened_at: string | null; signed_at: string | null; told_at: string | null; told_count: number;
  link_until: string | null; ended: boolean; can_remind: boolean; known?: { phone: string | null; business: string | null } | null
}
export interface DocRow { id: string; number: string; title: string; state: State; created_at: string; sent_at: string | null; signed_at: string | null; withdrawn_at: string | null; filed: boolean; signers: SignerRow[] }
export interface DocView extends DocRow {
  pages: number; fields: Field[]; after_note: string | null; updated_at: string; withdrawn_why: string | null; files_gone: boolean; by: string | null; any_signed: boolean; from: { id: string; number: string } | null
}
/** What the private link shows. `expired` carries nothing else. */
export type SignPage = { status: 'expired' } | {
  status: 'open' | 'signed'; number: string; title: string; name: string; place: number; pages: number; until: string; signed_at: string | null; filed: boolean; waiting: number; file_sha256: string; fields: Field[]
};
/** The words of a business, the same object for every part. `find`: who the search finds ("a client or a supplier"). */
export interface SignWords { brand: string; find: string; party: Record<string, string>; timeZone: string; base: string; api: string; vendor?: string }

export const KIND_WORD: Record<Kind, string> = { signature: 'Signature', initials: 'Initials', name: 'Full name', date: 'Date signed', text: 'Text', check: 'Tick box' };
export const STATE_WORD: Record<State, string> = { draft: 'Not sent yet', sent: 'Sent', opened: 'Opened', part: 'Partly signed', signed: 'Signed', withdrawn: 'Withdrawn', expired: 'Link ended' };
export const SIZE: Record<Kind, [number, number]> = { signature: [0.32, 0.05], initials: [0.1, 0.03], name: [0.3, 0.024], date: [0.18, 0.024], text: [0.3, 0.024], check: [0.025, 0.02] };
export const MAX_FIELDS = 120, MAX_SIGNERS = 10;
export const MAX_MB = 15, MAX_PAGES = 60;
export const signerOf = (f: Pick<Field, 'n'>): number => f.n ?? 0;

const day = (iso: string, timeZone: string) => new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso));
/** "January 5, 2027". A plain date is that date everywhere. */
export const signDay = (iso: string, timeZone: string): string => day(iso, /^\d{4}-\d{2}-\d{2}$/.test(iso) ? 'UTC' : timeZone);
export const signWhen = (iso: string, timeZone: string): string => `${day(iso, timeZone)}, ${new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(/\s/g, ' ')}`;

/** The last thing that happened, for the list and the phone app. */
export function stateLine(d: DocRow, timeZone: string): string {
  const at = (iso: string | null | undefined) => (iso ? signWhen(iso, timeZone) : ''), n = d.signers.length, done = d.signers.filter((s) => s.signed_at).length;
  const last = (k: 'opened_at' | 'link_until') => d.signers.map((s) => s[k]).filter((v): v is string => !!v).sort((a, b) => Date.parse(a) - Date.parse(b)).pop();
  switch (d.state) {
    case 'draft': return `Uploaded ${at(d.created_at)}`;
    case 'sent': return `Sent ${at(d.sent_at)}, not opened yet`;
    case 'opened': return `Opened ${at(last('opened_at'))}, not signed yet`;
    case 'part': return `${done} of ${n} signed, waiting for ${d.signers.filter((s) => !s.signed_at).map((s) => s.name).join(', ')}`;
    case 'signed': return `Signed ${at(d.signed_at)}`;
    case 'withdrawn': return `Withdrawn ${at(d.withdrawn_at)}`;
    default: return `The link ended ${last('link_until') ? signDay(last('link_until')!, timeZone) : ''}${done ? `, ${done} of ${n} signed` : ''}`.trim();
  }
}

const r5 = (v: number) => Math.round(v * 100000) / 100000;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
/** Inside its page and large enough to grab. */
export function onPage<T extends Pick<Field, 'x' | 'y' | 'w' | 'h'>>(f: T): T {
  const w = clamp(f.w, 0.015, 1), h = clamp(f.h, 0.01, 1);
  return { ...f, w: r5(w), h: r5(h), x: r5(clamp(f.x, 0, 1 - w)), y: r5(clamp(f.y, 0, 1 - h)) };
}
export function nextId(fields: readonly Field[]): string {
  const used = new Set(fields.map((f) => f.id));
  let n = fields.length + 1;
  while (used.has(`f${n}`)) n++;
  return `f${n}`;
}
/** What still stops the document from going out, in plain words. */
export function problems(fields: readonly Field[], signers: readonly Pick<SignerIn, 'name' | 'email'>[]): string[] {
  const out: string[] = [];
  signers.forEach((s, i) => {
    const who = s.name.trim() || (signers.length > 1 ? `signer ${i + 1}` : '');
    if (s.name.trim().length < 2 || !s.email.includes('@')) out.push(`Enter the name and email of ${signers.length > 1 ? `signer ${i + 1}` : 'the person who signs'}.`);
    if (!fields.some((f) => f.kind === 'signature' && signerOf(f) === i)) out.push(signers.length > 1 ? `Add a place for the signature of ${who}.` : 'Add a place for the signature.');
  });
  const empty = fields.filter((f) => f.who === 'us' && f.kind === 'text' && !f.value?.trim()).length;
  if (empty) out.push(`${empty === 1 ? 'One place of ours is' : `${empty} places of ours are`} empty: fill it in, or let a signer fill it in.`);
  if (fields.length > MAX_FIELDS) out.push(`A document takes up to ${MAX_FIELDS} places. Remove some.`);
  return out;
}
/** The places when signer `i` is taken off the list: theirs go, and those of the people after them move up. */
export const withoutSigner = (fields: readonly Field[], i: number): Field[] =>
  fields.filter((f) => f.who === 'us' || signerOf(f) !== i).map((f) => (f.who === 'signer' && signerOf(f) > i ? { ...f, n: signerOf(f) - 1 } : f));

// the standard PDF fonts hold these letters only: anything else would print as a question mark, so it is refused in words
const NOT_PRINTABLE = /[^\x20-\x7e\xa0-\xff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]/u;
export const cleanText = (s: unknown, max = 500): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** The first letter the PDF cannot print, or null. */
export const notPrintable = (s: string): string | null => NOT_PRINTABLE.exec(s)?.[0] ?? null;
export const cannotPrint = (letter: string): string => `The PDF cannot print "${letter}". Write it with the letters A to Z.`;

/** The places as they are saved: known keys only, in the right types. Null when it is not a list of places. */
export function readFields(v: unknown): Field[] | null {
  if (!Array.isArray(v) || v.length > MAX_FIELDS) return null;
  const out: Field[] = [];
  for (const raw of v as Array<Record<string, unknown> | null>) {
    if (!raw || typeof raw !== 'object') return null;
    const n = (k: string) => (typeof raw[k] === 'number' && Number.isFinite(raw[k]) ? (raw[k] as number) : NaN);
    const kind = raw.kind as Kind, who: Who = raw.who === 'us' && (kind === 'text' || kind === 'check') ? 'us' : 'signer';
    if (typeof raw.id !== 'string' || !/^[a-z0-9]{1,12}$/.test(raw.id) || !Object.hasOwn(KIND_WORD, String(kind)) || !Number.isInteger(raw.page) || ['x', 'y', 'w', 'h'].some((k) => Number.isNaN(n(k)))) return null;
    const at = raw.n === undefined || who === 'us' ? 0 : raw.n;
    if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at >= MAX_SIGNERS) return null;
    const label = cleanText(raw.label, 80), value = who === 'us' ? cleanText(raw.value) : '';
    out.push({ ...onPage({ id: raw.id, kind, who, page: raw.page as number, x: n('x'), y: n('y'), w: n('w'), h: n('h') }), ...(at ? { n: at } : {}), ...(label ? { label } : {}), ...(value ? { value } : {}), ...(who === 'signer' && kind === 'text' && raw.required !== false ? { required: true } : {}) });
  }
  return out;
}

// ---------------------------------------------------------------- the finder
export interface TextItem { str: string; x: number; y: number; w: number; h: number }
/** A form field of the PDF itself, its box in parts of the page. */
export interface Widget { type: string; name: string; checkBox: boolean; filled: boolean; x: number; y: number; w: number; h: number }
/** One page: its size in points and the text on it, each run from its left end on the baseline, counted from the bottom left. */
export interface PageText { w: number; h: number; items: TextItem[]; widgets?: Widget[] }

export function kindOf(label: string): Kind {
  const s = label.toLowerCase();
  if (/initial/.test(s)) return 'initials';
  if (/signature|sign here|signed by|\bsign\b/.test(s)) return 'signature';
  if (/\bdate\b|\bdated\b/.test(s)) return 'date';
  if (/^(print(ed)?\s+|full\s+|your\s+)?name\b|\bprint(ed)? name\b|name of (the )?(signer|person)/.test(s)) return 'name';
  return 'text';
}
// a run of text gives its whole width only: letters are weighed by how wide they print, so a line starts where it is drawn
const wide = (s: string): number => [...s].reduce((t, c) => t + (/[iljtfrI.,:;'! |()]/.test(c) ? 0.29 : /[A-Zmw]/.test(c) ? 0.7 : 0.55), 0);
const LABEL_ONLY = /^(.{0,40}?\b)?(signature|initials?|date|dated|name|print name|printed name)\s*:?\s*$/i;
const BLANK = /_{3,}|\.{6,}/g;
const hasBlank = (s: string) => /_{3,}|\.{6,}/.test(s);

/** The places of one page: each blank line (underscores, or a row of dots) named by the words before or under it; and each
 *  label ("Signature:", "Date", "Name") with nothing after it, the box to its right. In reading order. */
function findBlanks(p: PageText, page: number): Field[] {
  const W = p.w, H = p.h, rows: TextItem[][] = [];
  for (const it of p.items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r[0]!.y - it.y) <= Math.max(2, r[0]!.h * 0.4));
    if (row) row.push(it); else rows.push([it]);
  }
  for (const r of rows) r.sort((a, b) => a.x - b.x);
  const out: Field[] = [];
  const box = (kind: Kind, words: string, x0: number, x1: number, base: number, h: number) => {
    const bh = Math.max(kind === 'signature' ? 22 : 13, h * (kind === 'signature' ? 2.2 : 1.4)), bottom = base - 2;
    if ((x1 - x0) / W < 0.01) return;
    const f = onPage({ x: x0 / W, y: 1 - (bottom + bh) / H, w: (x1 - x0) / W, h: bh / H }), label = words.replace(/[:_.\s]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!out.some((g) => Math.abs(g.x - f.x) < 0.01 && Math.abs(g.y - f.y) < 0.01)) out.push({ id: '', kind, who: 'signer', page, ...f, ...(label ? { label } : {}) });
  };
  rows.forEach((row, li) => {
    const before = (item: number, upTo: string) => {
      const parts = [upTo];
      for (let k = item - 1; k >= 0; k--) {
        const s = row[k]!.str;
        if (hasBlank(s)) { parts.unshift(s.split(BLANK).pop() ?? ''); break; }
        parts.unshift(s);
      }
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    };
    row.forEach((it, k) => {
      const unit = it.w / (wide(it.str) || 1), upTo = (n: number) => it.x + wide(it.str.slice(0, n)) * unit;
      let had = false, last = 0;
      for (const m of it.str.matchAll(BLANK)) {
        had = true;
        const x0 = upTo(m.index), x1 = upTo(m.index + m[0].length);
        let label = before(k, it.str.slice(last, m.index)).slice(-60);
        last = m.index + m[0].length;
        // no words before it: the words printed under it (a line with "Signature" below)
        const below = rows[li + 1];
        if (!/[A-Za-z]{2,}/.test(label) && below && it.y - below[0]!.y <= it.h * 2.6) label = below.filter((b) => b.x + b.w > x0 - 2 && b.x < x1 + 2 && !hasBlank(b.str)).map((b) => b.str).join(' ');
        box(kindOf(label), label, x0, x1, it.y, it.h);
      }
      const m = had ? null : LABEL_ONLY.exec(it.str.trim());
      if (!m) return;
      const next = row[k + 1], end = it.x + it.w;
      if (next && next.x - end < W * 0.25) return;   // the value is printed after it
      const above = rows[li - 1];
      if (above && above[0]!.y - it.y <= Math.max(it.h, above[0]!.h) * 2.6 && above.some((a) => hasBlank(a.str) && a.x < end + 2 && a.x + a.w > it.x - 2)) return;   // the caption under a blank
      const x1 = Math.min(next ? next.x - 6 : W - 36, end + 6 + W * 0.32);
      if (x1 - end >= 40) box(kindOf(m[2]!), it.str.trim(), end + 6, x1, it.y, it.h);
    });
  });
  return out;
}
/** The name of a form field starts with a capital, as a person would write it. */
const big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const wordsOf = (name: string) => name.replace(/.*\./, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s*\d+$/, '').replace(/^(text|field|check ?box|undefined|untitled)$/i, '').trim().slice(0, 80);

/** Every place to fill in: the form fields of the PDF first, then the blanks in its text that no form field covers. A field
 *  that is filled in already stays as it is printed. */
export function findFields(pages: readonly PageText[]): Field[] {
  const all = pages.flatMap((p, i) => {
    const widgets = p.widgets ?? [];
    const own = widgets.filter((w) => !w.filled && (w.type !== 'Btn' || w.checkBox)).map((w): Field => {
      const label = big(wordsOf(w.name));
      return { id: '', kind: w.type === 'Sig' ? 'signature' : w.checkBox ? 'check' : kindOf(label), who: 'signer', page: i + 1, ...onPage({ x: w.x, y: w.y, w: w.w, h: w.h }), ...(label ? { label } : {}) };
    });
    const over = (f: Field) => widgets.some((w) => f.x < w.x + w.w && w.x < f.x + f.w && f.y < w.y + w.h && w.y < f.y + f.h);
    return [...own, ...findBlanks(p, i + 1).filter((f) => !over(f))].sort((a, b) => (Math.abs(a.y - b.y) > 0.012 ? a.y - b.y : a.x - b.x));
  });
  return all.slice(0, MAX_FIELDS).map((f, i) => ({ ...f, id: `f${i + 1}`, ...(f.kind === 'text' ? { required: true } : {}) }));
}
/** More than one signer: the first signature line is for the first, the next for the second, and so on; a name, a date or
 *  initials go with the signature closest to them. Everything else stays with the first. Staff see and change it. */
export function shareOut(fields: Field[], signers: number): Field[] {
  const lines = fields.filter((f) => f.kind === 'signature');
  if (signers < 2 || lines.length < 2) return fields;
  const of = new Map(lines.map((f, i) => [f.id, Math.min(i, signers - 1)] as const));
  const far = (a: Field, b: Field) => Math.abs(a.page - b.page) * 10 + Math.abs(a.y - b.y) + Math.abs(a.x - b.x) * 0.5;
  return fields.map((f) => {
    if (!['signature', 'name', 'date', 'initials'].includes(f.kind)) return f;
    const n = of.get(f.id) ?? of.get(lines.reduce((best, l) => (far(f, l) < far(f, best) ? l : best)).id)!;
    return n ? { ...f, n } : f;
  });
}
export interface Known { email: string; phone?: string | null; business?: string | null }
/** The text places we know the answer to become ours, with the answer in them. Staff see and change them before they send. */
export const fillKnown = (fields: Field[], k: Known): Field[] => fields.map((f) => {
  if (f.kind !== 'text' || f.who !== 'signer' || f.value) return f;
  const s = (f.label ?? '').toLowerCase();
  const v = /e-?mail/.test(s) ? k.email : /phone|mobile|\bcell/.test(s) ? k.phone : /(business|company|shop|legal) name|^(business|company)$/.test(s) ? k.business : null;
  return v ? { ...f, who: 'us', value: v, required: undefined } : f;
});

/** What a place shows on the page: the value, or null while it waits. */
export function shown(f: Field, v: { name?: string; date?: string; initials?: string; values?: Record<string, string> } = {}): string | null {
  switch (f.kind) {
    case 'name': return v.name || null;
    case 'date': return v.date || null;
    case 'signature': return v.name || null;
    case 'initials': return v.initials || null;
    case 'check': return (f.who === 'us' ? f.value : v.values?.[f.id]) ? 'X' : null;
    default: return (f.who === 'us' ? f.value : v.values?.[f.id]) || null;
  }
}
/** The spoken name of a place: what it is, then the words shown in it. */
export const named = (what: string, text: string | null): string => (text && !what.includes(text) ? `${what}: ${text}` : what);
export const initialsOf = (name: string): string => name.trim().split(/\s+/).map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 4);
