// REQ-132: a greeting on every holiday, with a small code and points. The rules are in sql/holiday-greetings.sql.tmpl; here is
// the minute job that sends them and the words an email needs. No React, so Node tests and the tick may import it.
export interface GreetingOffer { code?: string; bps?: number; max_cents?: number; ends_on?: string }
export interface GreetingRow {
  run_id: string; email: string; name: string | null; holiday: string; greeting: string; message: string;
  solemn: boolean; points: number; offer: GreetingOffer;
  /** A supplier (sql/greeting-partners.sql.tmpl): the words of the day only, and no shop button. */
  partner?: boolean;
}
export interface GreetingWords {
  subject: string; hello: string; message: string;
  /** Null on a day of remembrance and in a business without codes. */
  code: { code: string; saves: string; until: string } | null;
  /** Null for someone without a profile. */
  points: string | null;
}
const day = (iso: string): string => new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dollars = (c: number): string => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;

/** What one email says, in plain text: the business's own template escapes it and adds its look, address and unsubscribe link. */
export function greetingWords(r: Pick<GreetingRow, 'name' | 'greeting' | 'message' | 'solemn' | 'points' | 'offer'>): GreetingWords {
  const o = r.solemn ? {} : r.offer;
  return {
    subject: r.greeting,
    hello: `Hi ${r.name?.trim() || 'there'},`,
    message: r.message.charAt(0).toUpperCase() + r.message.slice(1),
    code: o.code && o.bps && o.max_cents && o.ends_on ? { code: o.code, saves: `${o.bps / 100}% off, up to ${dollars(o.max_cents)}`, until: day(o.ends_on) } : null,
    points: !r.solemn && r.points > 0 ? `${r.points.toLocaleString('en-CA')} points` : null
  };
}

export interface GreetingDeps {
  /** app.greeting_open() */
  open(): Promise<unknown>;
  /** app.greeting_next(limit) */
  next(limit: number): Promise<GreetingRow[]>;
  /** Writes one marketing email and hands it to app.greeting_queue(run, email, subject, html, text, unsubscribe link), which puts it
   *  in the outbox and marks the person in one step. False: somebody else already did. */
  queue(row: GreetingRow, words: GreetingWords): Promise<boolean>;
}

/** The minute job. A row whose email could not be queued stays waiting and is tried on the next minute. */
export async function runGreetings(d: GreetingDeps, limit = 25): Promise<{ queued: number; failed: number }> {
  await d.open();
  let queued = 0, failed = 0, first: unknown;
  for (const r of await d.next(limit)) {
    try { if (await d.queue(r, greetingWords(r))) queued++; } catch (e) { failed++; first ??= e; }
  }
  if (failed && !queued) throw new Error(`No greeting could be queued (${failed}): ${first instanceof Error ? first.message : String(first)}`);
  return { queued, failed };
}

export interface GreetingList {
  settings: { enabled: boolean; discount_bps: number; max_discount_cents: number; valid_days: number; points: number };
  rows: Array<{ code: string; name: string; greeting: string; message: string; solemn: boolean; enabled: boolean; next_on: string | null;
    last: { on: string; people: number; queued: number } | null }>;
}

/** An Admin's form as app.greeting_save takes it. The server action checks the Admin, then calls it with this. */
export function greetingForm(f: FormData): Record<string, string | number | boolean> {
  const s = (k: string): string => String(f.get(k) ?? '').trim();
  const code = s('code');
  if (code) return { code, enabled: f.get('enabled') === 'on', greeting: s('greeting'), message: s('message'), next_on: s('next_on') };
  const num = (k: string, scale = 1): number => {
    const n = Math.round(Number(s(k)) * scale);
    if (s(k) === '' || !Number.isFinite(n) || n < 0) throw new Error('Fill in each number');
    return n;
  };
  const out: Record<string, number | boolean> = { enabled: f.get('enabled') === 'on' };
  if (f.has('discount')) { out.discount_bps = num('discount', 100); out.max_discount_cents = num('most', 100); out.valid_days = num('days'); }
  if (f.has('points')) out.points = num('points');
  return out;
}
export const greetingDay = day;
