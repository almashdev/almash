// What's new for investors (reference platform release 50, 4300): built from the business's release notes, the same
// generated file the investor deck reads (kit learn: docs/releases/rNN.md into src/content/deck-updates.json), so
// nothing is read from the database. Nothing on the deny list is ever shown: another business's name, a vendor or
// tool, a cost or price, or build talk (schema, migrations, CI). A release with nothing left shows no points.
import type { DeckUpdate } from '../learn/types.ts';

export interface FeedItem { id: string; title: string; date: string | null; points: string[] }

/** Vendors, tools and build words an investor update never names. */
export const FEED_DENY: readonly RegExp[] = [
  /\$\s?\d/, /\b\d+(\.\d+)?\s?%/, /\b(cost|costs|price|prices|pricing|salary|wage|budget|invoice amount)\b/i,
  /\b(Stripe|Helcim|Amazon|SES|Resend|Cloudflare|OVH|Quo|Supabase|Postgres|GitHub|Vercel|Expo|Capacitor|Firebase|Twilio|OpenAI|Anthropic|Claude|Fable)\b/,
  /\b(CI|e2e|schema|migration|migrations|deploy|deployed|lint|typecheck|build machine|security audit|hotfix)\b/i,
  /\bR\d+\b/, /\bchange records?\b|\bdocs\/|\.md\b/i,
  /\b(not in this release|owner steps?|public keys?|into the build)\b/i, /\b[A-Z]+_[A-Z]+\b/,
  /`/
];

/** Marks of our own list, "(REQ-112)", "(0190)", "kit 0.17" or "(2026-12-26)", and a date in front say nothing to an investor: the date stands beside the title. */
const MARKS = /\s*\((?:[^()]*\bREQ-\d+[^()]*|\d{4}-\d{2}-\d{2}|kit \d[\d.]*|\d{4}(?:(?:,| and| to) ?\d{4})*)\)|,? kit \d+(?:\.\d+)+|^(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}:\s*|\s*\bREQ-\d+\b/g;
const plain = (s: string): string => s.replace(MARKS, '').replace(/\*\*|__/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
/** A note cut off in the middle ends at its last whole sentence. */
const whole = (s: string): string => (/(…|\.\.\.)$/.test(s) && s.includes('. ') ? s.slice(0, s.lastIndexOf('. ') + 1) : s);
const cleanTitle = (t: string): string => plain(t).replace(/^(?:R|Release )\d+(?:\.\d+)*[a-z]?\s*(?:port|part \d+)?\s*:\s*/i, '').replace(/^[a-z]/, (c) => c.toUpperCase());

/** A title that may not be shown becomes the release's number (`r60-suppliers` is "Release 60"), or "What changed" for a note named by its date. */
const nameless = (id: string): string => { const n = /^r?(\d{1,3}[a-z]?)(?![\da-z])/i.exec(id)?.[1]; return n ? `Release ${n.toUpperCase()}` : 'What changed'; };

/** The investor feed: newest first (dated releases first, then those not live yet), at most `limit` releases.
 *  `brands` are the names of the business's sister businesses (never shown: each portal names its own business only). */
export function investorFeed(updates: readonly DeckUpdate[], o: { brands?: readonly string[]; limit?: number; points?: number } = {}): FeedItem[] {
  const deny = [...FEED_DENY, ...(o.brands ?? []).filter((b) => b.trim().length > 1).map((b) => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'))];
  const ok = (s: string) => !deny.some((r) => r.test(s));
  const rows = updates.map((u) => ({
    id: u.id, date: u.date && /^\d{4}-\d{2}-\d{2}/.test(u.date) ? u.date.slice(0, 10) : null,
    title: ok(cleanTitle(u.title)) ? cleanTitle(u.title) : nameless(u.id),
    points: u.points.map((p) => whole(plain(p))).filter((p) => p.length > 3 && ok(p)).slice(0, o.points ?? 6)
  })).filter((r) => r.points.length > 0);
  rows.sort((a, b) => (a.date && b.date ? b.date.localeCompare(a.date) : a.date ? -1 : b.date ? 1 : b.id.localeCompare(a.id, undefined, { numeric: true })));
  return rows.slice(0, o.limit ?? rows.length);
}
