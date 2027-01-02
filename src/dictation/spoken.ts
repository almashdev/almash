// "Fill by voice" (REQ-112): what a spoken note holds for the fields of a form, found in plain code, no model. A field's own
// name said aloud comes first ("city Toronto, phone 416 555 0100"), then what its kind can recognise. Nothing is saved from
// here: the person reads each find and puts it in the form. Pure, for the app, a website and the tests.
import { maskNumbers } from './core.ts';

export type VoiceField = { id: string; label: string; kind: string; options?: ReadonlyArray<{ value: string; label: string }> };
export type Find = { id: string; label: string; value: string; /** as the person reads it */ says: string };

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Number words as digits: "two hundred and fifty dollars" is "250 dollars". A single word changes only before a unit ("one of them" stays). */
export function numerals(t: string): string {
  const w = Object.keys(NUM).join('|'), any = `(?:${w}|\\d+|hundred|thousand)`;
  return t.replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(new RegExp(`(?<![\\d.])\\b(?:${w}|\\d+(?=\\s+(?:hundred|thousand)\\b))(?:(?:\\s+and)?[\\s-]+${any})*\\b(?=(\\s+(?:dollars?|bucks|cents|cad|days?|weeks?|months?|hours?|nights?|guests?|people)\\b)?)`, 'gi'), (m, unit: string | undefined) => {
      const parts = m.toLowerCase().split(/[\s-]+/).filter((x) => x !== 'and');
      if (parts.length === 1 && !unit) return m;
      let total = 0, now = 0;
      for (const x of parts) {
        if (x === 'thousand') { total += (now || 1) * 1000; now = 0; } else if (x === 'hundred') now = (now || 1) * 100;
        else { const v = NUM[x] ?? Number(x); if (now % 100 && !(now % 10 === 0 && v < 10)) return m; now += v; } // "five six": two numbers
      }
      return String(total + now);
    })
    .replace(/(\$\s?)?(\d+)(\s*(?:dollars|bucks))?\s+and\s+(\d{1,2})\s+cents\b/gi, (m, d: string | undefined, a: string, b: string | undefined, c: string) => (d || b ? `${d ?? ''}${a}.${c.padStart(2, '0')}${b ?? ''}` : m));
}

/** One day named in words (tomorrow, a weekday, "December 20th", 2026-12-20) as YYYY-MM-DD, or null. A day with no year is the next one. */
export function dayIn(t: string, now: Date): string | null {
  const s = t.toLowerCase();
  const say = (y: number, m: number, d: number) => { const x = new Date(y, m, d, 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const add = (n: number) => say(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const iso = /\b20\d{2}-\d{2}-\d{2}\b/.exec(s);
  if (iso) return iso[0];
  const names = MONTHS.join('|'), year = '(?:,?\\s+(20\\d{2})\\b)?';
  const md = new RegExp(`\\b(${names})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${year}`).exec(s), dm = md ? null : new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${names})\\b${year}`).exec(s);
  if (md || dm) {
    const m = MONTHS.indexOf(md ? md[1]! : dm![2]!), d = Number(md ? md[2] : dm![1]), y = Number((md ?? dm)![3] ?? 0);
    if (d < 1 || d > new Date(y || now.getFullYear(), m + 1, 0).getDate()) return null;
    const got = say(y || now.getFullYear(), m, d);
    return !y && got < add(0) ? say(now.getFullYear() + 1, m, d) : got;
  }
  if (/\bday after tomorrow\b/.test(s)) return add(2);
  if (/\btomorrow\b/.test(s)) return add(1);
  if (/\b(today|tonight)\b/.test(s)) return add(0);
  if (/\byesterday\b/.test(s)) return add(-1);
  const w = new RegExp(`\\b(${WEEK.join('|')})\\b`).exec(s);
  return w ? add((WEEK.indexOf(w[1]!) - now.getDay() + 7) % 7 || 7) : null;
}

const EMAIL = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/;
const PHONE = /(?:\+?1[ .-]?)?\(?\b(\d{3})\)?[ .-]?(\d{3})[ .-]?(\d{4})\b/;
/** "sam at example dot com" as an address. */
const address = (s: string) => s.replace(/\b([\w.+-]+)\s+at\s+([\w-]+(?:\s+dot\s+[\w-]+)+)\b/gi, (_, a: string, b: string) => `${a}@${b.replace(/\s+dot\s+/gi, '.')}`);
const phoneOf = (s: string) => { const m = PHONE.exec(s.replace(EMAIL, '')); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const moneyOf = (s: string) => /\$\s?(\d+(?:\.\d{1,2})?)\b(?!\.\d|\s*(?:k|grand|thousand|hundred|million)\b)/i.exec(s)?.[1] ?? /\b(\d+(?:\.\d{1,2})?)\s*(?:dollars|bucks|cad)\b/i.exec(s)?.[1] ?? null;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (label: string) => label.replace(/\([^)]*\)/g, ' ').replace(/[*:?]/g, ' ').replace(/^\s*(your|the|a)\s+/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Never filled by voice: what nobody should say aloud. */
const SECRET = /\b(password|passcode|pin|code|card|cvv|cvc|sin|account number|transit|institution|iban|licence number|license number|passport)\b/i;
const isPhone = (f: VoiceField) => /\b(phone|mobile|cell|telephone)\b/i.test(f.label), isMoney = (f: VoiceField) => /\b(price|amount|budget|cost|rate|total|deposit|fee|rent)\b|\$/i.test(f.label);
const clean = (s: string) => s.replace(/^[\s,.:;-]*(?:(?:is|are|was|number is|it's|it is)\b)?[\s,.:;-]*/i, '').replace(/[\s,.;:-]+(?:and|then)?[\s,.;:-]*$/i, '').trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One field's value out of the words said for it, or null when they are not of its kind. */
function read(f: VoiceField, s: string, now: Date): { value: string; says: string } | null {
  const same = (v: string | null | undefined) => (v ? { value: v, says: v } : null);
  if (f.kind === 'email') return same(EMAIL.exec(s)?.[0].toLowerCase());
  if (f.kind === 'date') return same(dayIn(s, now));
  if (f.kind === 'number') return same(moneyOf(s) ?? /(?<![\d.])\d+(?:\.\d+)?\b(?!\.\d|\s*(?:k|grand|thousand|hundred|million)\b)/i.exec(s.replace(EMAIL, ' ').replace(PHONE, ' '))?.[0]);
  if (f.kind === 'select') {
    const hits = (f.options ?? []).filter((o) => o.value && bare(o.label) && new RegExp(`\\b${escape(bare(o.label))}\\b`, 'i').test(s)).sort((a, b) => b.label.length - a.label.length);
    // "standard" is inside "standard plus": the longest one said is meant; two different ones are a guess, so none
    const one = hits[0];
    return one && hits.every((h) => bare(one.label).includes(bare(h.label))) ? { value: one.value, says: one.label } : null;
  }
  if (isPhone(f)) return same(phoneOf(s));
  const end = f.kind === 'long' ? /[.!?]\s*$/.exec(s)?.[0].trim() ?? '' : '';   // a description keeps its full stop
  const words = clean(s) && clean(s) + end;
  return words ? same(cap(words)) : null;
}

/** Everything the words hold for these fields, in the form's order, with card-like numbers removed first. */
export function spokenFields(raw: string, fields: readonly VoiceField[], now: Date = new Date()): { text: string; finds: Find[] } {
  const text = maskNumbers(raw.replace(/\s+/g, ' ').trim());
  const said = address(numerals(text));
  const open = fields.filter((f) => ['text', 'email', 'number', 'long', 'date', 'select'].includes(f.kind) && !SECRET.test(f.label));
  // where each field's own name is said; the longest name wins a place ("start date" before "date")
  const marks: Array<{ f: VoiceField; at: number; end: number }> = [];
  for (const f of [...open].sort((a, b) => bare(b.label).length - bare(a.label).length)) {
    const name = bare(f.label);
    if (name.length < 3) continue;
    const re = new RegExp(`\\b(?:(?:my|the|your|their)\\s+)?${escape(name)}\\b`, 'gi');
    for (let m = re.exec(said); m; m = re.exec(said)) {
      const at = m.index, end = at + m[0].length;
      if (marks.some((x) => at < x.end && end > x.at)) continue;
      marks.push({ f, at, end });
      break;
    }
  }
  marks.sort((a, b) => a.at - b.at);
  const got = new Map<string, { value: string; says: string }>();
  for (const [i, m] of marks.entries()) {
    const v = read(m.f, said.slice(m.end, marks[i + 1]?.at), now);
    if (v) got.set(m.f.id, v);
  }
  // what a kind recognises by itself, only where one field of the form can mean it
  const free = (test: (f: VoiceField) => boolean) => { const all = open.filter(test); return all.length === 1 && !got.has(all[0]!.id) ? all[0]! : null; };
  const put = (f: VoiceField | null, v: string | null | undefined) => { if (f && v) got.set(f.id, { value: v, says: v }); };
  put(free((f) => f.kind === 'email'), EMAIL.exec(said)?.[0].toLowerCase());
  put(free((f) => (f.kind === 'text' || f.kind === 'number') && isPhone(f)), phoneOf(said));
  put(free((f) => f.kind === 'date'), dayIn(said, now));
  put(free((f) => f.kind === 'number' && isMoney(f)), moneyOf(said));
  for (const f of open) if (f.kind === 'select' && !got.has(f.id)) { const v = read(f, said, now); if (v && v.says.length > 3) got.set(f.id, v); }
  // the one box for a description takes the words as they were said
  put(free((f) => f.kind === 'long'), text);
  return { text, finds: open.flatMap((f) => { const v = got.get(f.id); return v ? [{ id: f.id, label: f.label, ...v }] : []; }) };
}
