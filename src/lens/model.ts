// Lens (Almash REQ-103, ported from the reference platform's Lens): the site's own page analytics, written for Almash and not
// taken from a service. What it records, what it never records, and the checks the browser, the route and the tests share.
// It runs in the browser's recorder, in the route that stores it and in the unit tests.
//
// Recorded only after the visitor accepts analytics in the cookie notice, on public pages only, never what a person types:
// clicks (where, and which kind of element), rage clicks, dead clicks, how far down the page they read, and a masked copy of
// the page (inputs emptied, emails and phone numbers hidden, no scripts) so staff can see what they saw.

import { storedPath } from '../track/shared.ts';

/** Pages Lens never records: every page about one person (account, profile, booking, pay, invoice, sign, portals, staff), every
 *  form flow and every page shown after one (confirm, thank-you, success). */
const SKIP = /^\/(admin|staff|ops|field|hub|investor|investors|owner|owners|partner|partners|portal|account|accounts|me|my|my-[a-z0-9-]+|profile|settings|dashboard|messages|sign|sign-in|signin|sign-up|signup|log-in|login|logout|register|create-account|onboarding|forgot-password|reset-password|update-password|verify|confirm|confirmation|two-step|oauth|auth|sso|break-glass|account-link|pay|payment|payments|checkout|invoice|invoices|receipt|receipts|agreement|agreements|upload|uploads|book|booking|bookings|reserve|request|requests|quote|offer|offers|order|orders|cart|enquiry|enquiries|contact|apply|careers|thank-you|success|unsubscribe|r|go|m|d|p|t|api|internal|app|files|evidence|capture|kiosk|live-map)(\/|$)/i;
/** A language prefix on an address (/fr/cars): the rest decides. */
const LANG = /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/|$)/i;
/** True when Lens must not record this address. `extra` is the brand's own list of private first segments. An address that
 *  holds a private link's key is never recorded, listed or not. */
export function lensSkip(path: string, extra?: RegExp): boolean {
  if (!path.startsWith('/') || storedPath(path) !== path.split(/[?#]/)[0]) return true;
  const rest = path.replace(LANG, '') || '/';
  return SKIP.test(path) || SKIP.test(rest) || Boolean(extra && (extra.test(path) || extra.test(rest)));
}

export type LensDevice = 'phone' | 'tablet' | 'desktop';
/** The layout a page was drawn in decides which heat map a click belongs to, so the width decides, not the browser's name. */
export function deviceOfWidth(w: number): LensDevice { return w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop'; }

// ------------------------------------------------------------------ masking
const EMAIL = /[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[a-z]{2,}/gi;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
const LONG_NUMBER = /\d(?:[\s-]?\d){8,}/g;
/** Text as the copy keeps it: an email, a phone number or a long number (a card, a licence) becomes dots. */
export function maskText(s: string): string {
  return s.replace(EMAIL, '••••@••••').replace(PHONE, '•••-•••-••••').replace(LONG_NUMBER, '••••••••');
}

// ------------------------------------------------------------------ rage clicks
export interface Rage { hit(x: number, y: number, t: number): boolean }
/** Three clicks within a second and 40 pixels of each other: the person is angry, or the page did not answer. True on the
 *  third click and on every one after it that keeps the pace. */
export function createRage(o: { count?: number; ms?: number; px?: number } = {}): Rage {
  const count = o.count ?? 3, ms = o.ms ?? 1000, px = o.px ?? 40;
  let hits: Array<[number, number, number]> = [];
  return {
    hit(x, y, t) {
      hits = hits.filter((h) => t - h[2] <= ms && Math.hypot(h[0] - x, h[1] - y) <= px);
      hits.push([x, y, t]);
      return hits.length >= count;
    }
  };
}

// ------------------------------------------------------------------ where a visit came from
export type LensGroup = 'ai' | 'search' | 'ads' | 'social' | 'email' | 'referral' | 'direct';
/** AI answer engines first: a visit from one is named, so staff see how much traffic AI answers send. */
const CHANNELS: Array<[string, string, LensGroup, RegExp]> = [
  ['chatgpt', 'ChatGPT', 'ai', /(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com)$/],
  ['perplexity', 'Perplexity', 'ai', /(^|\.)perplexity\.ai$/],
  ['claude', 'Claude', 'ai', /(^|\.)claude\.ai$/],
  ['gemini', 'Gemini', 'ai', /(^|\.)(gemini\.google\.com|bard\.google\.com)$/],
  ['copilot', 'Copilot', 'ai', /(^|\.)copilot\.microsoft\.com$/],
  ['meta_ai', 'Meta AI', 'ai', /(^|\.)meta\.ai$/],
  ['deepseek', 'DeepSeek', 'ai', /(^|\.)deepseek\.com$/],
  ['mistral', 'Le Chat', 'ai', /(^|\.)chat\.mistral\.ai$/],
  ['you', 'You.com', 'ai', /(^|\.)you\.com$/],
  ['google', 'Google', 'search', /(^|\.)google\.[a-z.]+$/],
  ['bing', 'Bing', 'search', /(^|\.)bing\.com$/],
  ['duckduckgo', 'DuckDuckGo', 'search', /(^|\.)duckduckgo\.com$/],
  ['yahoo', 'Yahoo', 'search', /(^|\.)yahoo\.[a-z.]+$/],
  ['brave', 'Brave Search', 'search', /(^|\.)search\.brave\.com$/],
  ['ecosia', 'Ecosia', 'search', /(^|\.)ecosia\.org$/],
  ['facebook', 'Facebook', 'social', /(^|\.)(facebook\.com|fb\.com|l\.facebook\.com)$/],
  ['instagram', 'Instagram', 'social', /(^|\.)instagram\.com$/],
  ['linkedin', 'LinkedIn', 'social', /(^|\.)(linkedin\.com|lnkd\.in)$/],
  ['x', 'X', 'social', /(^|\.)(x\.com|twitter\.com|t\.co)$/],
  ['reddit', 'Reddit', 'social', /(^|\.)reddit\.com$/],
  ['youtube', 'YouTube', 'social', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['tiktok', 'TikTok', 'social', /(^|\.)tiktok\.com$/]
];
const UTM_AI = /^(chatgpt(\.com)?|openai|perplexity|claude|gemini|copilot)$/i;
export const CHANNEL_LABEL: Record<string, string> = Object.fromEntries([...CHANNELS.map((c) => [c[0], c[1]]), ['ads', 'Paid ads'], ['email', 'Email'], ['referral', 'Other sites'], ['direct', 'Direct']]);

/** The channel of a visit, from the referring host and the utm tags: AI answer engines named, then search, ads, social, email. */
export function lensChannel(refHost: string | null | undefined, utm: { source?: string; medium?: string } = {}): { channel: string; group: LensGroup } {
  const host = (refHost ?? '').toLowerCase().replace(/^www\./, '');
  const src = (utm.source ?? '').toLowerCase(), med = (utm.medium ?? '').toLowerCase();
  if (src && UTM_AI.test(src)) { const c = CHANNELS.find((x) => x[2] === 'ai' && src.startsWith(x[0].split('_')[0]!)); return { channel: c?.[0] ?? 'chatgpt', group: 'ai' }; }
  for (const [k, , g, re] of CHANNELS) if (g === 'ai' && host && re.test(host)) return { channel: k, group: g };
  if (/^(cpc|ppc|paid|paidsearch|paid_social|display|cpm)$/.test(med)) return { channel: 'ads', group: 'ads' };
  if (med === 'email' || src === 'newsletter') return { channel: 'email', group: 'email' };
  for (const [k, , g, re] of CHANNELS) if (host && re.test(host)) return { channel: k, group: g };
  if (host) return { channel: 'referral', group: 'referral' };
  return { channel: 'direct', group: 'direct' };
}

// ------------------------------------------------------------------ what the browser sends
export interface LensClick { k: 'c' | 'r' | 'd'; x: number; y: number; sel: string; t: number }
export interface LensPos { sx: number; sy: number; cx: number; cy: number; vw: number; vh: number; dh: number }
export interface LensBatch {
  sid: string; pv: string; path: string; dev: LensDevice; vw: number; vh: number; dh: number; depth: number; act: number;
  clicks: LensClick[];
  /** the replay track: [milliseconds from the page's start, 0 move | 1 scroll | 2 click, a, b] */
  track?: number[][];
  /** the masked page, gzip then base64 */
  z?: string;
  /** a frame for a staff member watching now */
  live?: boolean; pos?: LensPos;
  /** only asking whether anyone is watching */
  poll?: boolean;
  /** the page just opened (with the referring host and utm tags of the visit) / the page is closing */
  start?: boolean; fin?: boolean;
  ref?: string; utm?: { source?: string; medium?: string };
}
/** The largest body the route reads, and the largest packed page copy it keeps. */
export const MAX_LENS_BYTES = 320_000;
export const MAX_Z_CHARS = 230_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo);
const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').slice(0, n) : '');

/** The batch as the database expects it, or null when it is not one: every number clamped, every string cut short, the track
 *  and the clicks capped, the address kept without its query (a query can carry a token or an email). */
export function cleanLens(raw: unknown, skip?: RegExp): LensBatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.sid !== 'string' || !UUID.test(r.sid)) return null;
  const path = cut(r.path, 300).split(/[?#]/)[0]!;
  if (!path.startsWith('/') || lensSkip(path, skip)) return null;
  const pv = typeof r.pv === 'string' && UUID.test(r.pv) ? r.pv : '';
  if (!pv && r.poll !== true) return null;
  const vw = int(r.vw, 200, 4000);
  const out: LensBatch = { sid: r.sid, pv: pv || r.sid, path, dev: deviceOfWidth(vw), vw, vh: int(r.vh, 200, 4000), dh: int(r.dh, 0, 200_000),
    depth: int(r.depth, 0, 100), act: int(r.act, 0, 6 * 3600_000), clicks: [] };
  if (Array.isArray(r.clicks)) {
    for (const c of r.clicks.slice(0, 40)) {
      if (!c || typeof c !== 'object') continue;
      const k = (c as LensClick).k;
      if (k !== 'c' && k !== 'r' && k !== 'd') continue;
      out.clicks.push({ k, x: int((c as LensClick).x, 0, 1000), y: int((c as LensClick).y, 0, 200_000), sel: cut((c as LensClick).sel, 80), t: int((c as LensClick).t, 0, 6 * 3600_000) });
    }
  }
  if (Array.isArray(r.track)) {
    const tr: number[][] = [];
    for (const e of r.track.slice(0, 400)) {
      if (!Array.isArray(e) || e.length < 3) continue;
      tr.push([int(e[0], 0, 6 * 3600_000), int(e[1], 0, 2), int(e[2], 0, 200_000), int(e[3], 0, 200_000)]);
    }
    if (tr.length) out.track = tr;
  }
  if (typeof r.z === 'string' && r.z.length > 20 && r.z.length <= MAX_Z_CHARS && /^[A-Za-z0-9+/=]+$/.test(r.z)) out.z = r.z;
  if (r.live === true) out.live = true;
  if (r.poll === true) out.poll = true;
  if (r.start === true) {
    out.start = true;
    const host = cut(r.ref, 200).toLowerCase();
    if (/^[a-z0-9.-]+$/.test(host)) out.ref = host;
    if (r.utm && typeof r.utm === 'object') {
      const u = r.utm as Record<string, unknown>;
      out.utm = { source: cut(u.source, 60) || undefined, medium: cut(u.medium, 60) || undefined };
    }
  }
  if (r.fin === true) out.fin = true;
  if (r.pos && typeof r.pos === 'object') {
    const p = r.pos as Record<string, unknown>;
    out.pos = { sx: int(p.sx, 0, 10_000), sy: int(p.sy, 0, 200_000), cx: int(p.cx, 0, 10_000), cy: int(p.cy, 0, 10_000), vw, vh: out.vh, dh: out.dh };
  }
  return out;
}

/** Whether a session is one of those whose page copy and replay are kept: its id decides, the same every time. */
export function lensSampled(sid: string, percent: number): boolean { return Number.parseInt(sid.slice(0, 8), 16) % 100 < percent; }

// ------------------------------------------------------------------ the copy, before staff see it
/** The policy every copy carries, so a staff browser fetches nothing from a copy but the site's own files: no script, no
 *  frame, no connection, images and styles from the site itself only. */
export const COPY_CSP = "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:";
const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${COPY_CSP}">`;
/** True for an address a copy may load: relative to the site, the site's own origin, or an inline image. */
function ownUrl(raw: string, origin?: string): boolean {
  const u = raw.trim().replace(/&amp;/g, '&');
  if (!u) return true;
  if (/^data:image\/(png|gif|jpe?g|webp|avif|svg\+xml)[;,]/i.test(u)) return true;
  if (u.startsWith('//') || u.startsWith('\\') || /^[a-z][a-z0-9+.-]*:/i.test(u)) return Boolean(origin && (u === origin || u.startsWith(origin + '/')));
  return true;
}
const ownSrcset = (v: string, origin?: string) => v.split(',').every((c) => ownUrl(c.trim().split(/\s+/)[0] ?? '', origin));
const noQuery = (u: string) => u.replace(/[?#].*$/s, '');

/** Attributes that only place or size a shape: masking a long decimal there loses the shape. */
const DRAWN = /(\s(?:style|d|points|viewBox|transform|gradientTransform|[xy][12]?|[cfr][xy]|r|d[xy]|width|height|offset|stroke-(?:width|dasharray|dashoffset))\s*=\s*(?:"[^"]*"|'[^']*'))/i;

/** Emails, phone and long numbers in the text and the attributes of a copy become dots; the numbers of a stylesheet, of an inline
 *  style and of a drawing (a path, its points) are the page's look and stay (REQ-112). */
const maskMarkup = (html: string) => html.split(/(<style\b[^<>]*>[\s\S]*?(?:<\/style\s*>|$))/i).map((part, i) => (i % 2 ? part
  : part.replace(/(^|>)([^<>]+)/g, (_m, a: string, t: string) => a + maskText(t))
    .split(DRAWN).map((x, j) => (j % 2 ? x : maskText(x))).join(''))).join('');

/** What a staff screen draws, whatever was stored: no script, no event attribute, no script address, no meta refresh, no
 *  frames, no forms to submit, no address of another site (src, srcset, poster, CSS url() and @import), no query string on a
 *  link, no data-*, title, alt or placeholder text, and a Content-Security-Policy that blocks any other fetch. The viewer is
 *  also a sandbox without scripts; this keeps a forged copy a picture. `origin` is the site's own origin. */
export function sanitizeCopy(html: string, origin?: string): string {
  let s = html;
  // Only elements that have an end tag go up to it (or to the end of the text). base, meta, embed and frame have none: that rule
  // took the whole page with them, and the recorder puts a base first in every copy, so every replay, heat map and live screen
  // was blank (REQ-103). Again until nothing changes: a removed tag can leave the halves of another one side by side.
  // A removed attribute leaves a space, so the text round it never joins into a new tag or handler.
  // Five rounds at most: only a forged copy needs more, and it is not drawn.
  for (let was = '', n = 0; was !== s; n++) {
    if (n === 5) return '';
    was = s;
    s = s.replace(/<(script|noscript|iframe|object|frameset|applet|template)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
    s = s.replace(/<(?:script|iframe|object|embed|frame|base|meta|link\b[^<>]*rel=["']?(?:preload|modulepreload|prefetch|dns-prefetch|preconnect))[^>]*(?:>|$)/gi, '');
  }
  // an attribute may follow a slash or a quote with no space (<img/onerror=, src="a"onerror=): the rules below look for a space
  s = s.replace(/([/"'])(?=(?:on[a-z]+|(?:xlink:)?href|src|srcset|srcdoc|action|formaction|style|poster|data|ping)\s*=)/gi, '$1 ');
  s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+)?/gi, ' ');
  s = s.replace(/\s(?:action|formaction|srcdoc|ping)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+)/gi, ' ');
  s = s.replace(/\s(href|src|xlink:href|data)\s*=\s*(?:(["'])\s*)?(?:javascript|vbscript|data:text\/html)[^"'>\s]*\2/gi, ' $1="#"');
  // link addresses go: one can hold a private key (copies stored before the recorder dropped them)
  s = s.replace(/<(?:a|area)\b(?:"[^"]*"|'[^']*'|[^<>"'])*>/gi, (m) => m.replace(/\s((?:xlink:)?href|ping)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ' $1="#"'));
  s = s.replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, (m) => (/expression\s*\(|javascript:|url\(\s*(?:["']\s*)?javascript/i.test(m) ? ' ' : m));
  // attributes that carry words about a person or a record, or load something
  s = s.replace(/\s(?:data-[a-z0-9_.:-]*|title|alt|placeholder)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ' ');
  s = s.replace(/\s(src|poster|srcset|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, n: string, a?: string, b?: string, c?: string) => {
    const v = a ?? b ?? c ?? '';
    return (n.toLowerCase() === 'srcset' ? ownSrcset(v, origin) : ownUrl(v, origin)) ? m : ' ';
  });
  s = s.replace(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_m, a?: string, b?: string) => ` href="${noQuery(a ?? b ?? '') || '#'}"`);
  s = s.replace(/url\((?:([^()"']*)|\s*"([^"]*)"\s*|\s*'([^']*)'\s*)\)/gi, (m, a?: string, b?: string, c?: string) => (ownUrl(a ?? b ?? c ?? '', origin) ? m : 'url()'));
  s = s.replace(/@import\s+(?:"([^"]*)"|'([^']*)')[^;]*;?/gi, (m, a?: string, b?: string) => (ownUrl(a ?? b ?? '', origin) ? m : ' '));
  s = maskMarkup(s);
  // the policy is always the first thing the browser reads: a copy cannot move it with a <head> of its own (in a comment, say)
  return '<!doctype html><head>' + CSP_META + s.replace(/<!doctype[^<>]*>/gi, ' ');
}

/** The radius of a heat spot for a page drawn at this width. */
export function heatRadius(vw: number): number { return Math.max(18, Math.round(vw / 40)); }

/** Scroll depth as the share of views that reached each tenth of the page, from each view's furthest point. */
export function depthBands(depths: number[]): number[] {
  const out: number[] = [];
  const n = depths.length;
  for (let b = 10; b <= 100; b += 10) out.push(n ? Math.round((depths.filter((d) => d >= b).length / n) * 100) : 0);
  return out;
}

/** Where the cursor and the scroll were at a moment of a replay track. */
export function stateAt(track: number[][], t: number): { cx: number; cy: number; sy: number } {
  let cx = 0, cy = 0, sy = 0;
  for (const e of track) {
    if (e[0]! > t) break;
    if (e[1] === 0 || e[1] === 2) { cx = e[2]!; cy = e[3]!; } else if (e[1] === 1) sy = e[2]!;
  }
  return { cx, cy, sy };
}

/** "3 min ago", for the staff lists. */
export function agoWords(at: string | Date, now: Date = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - new Date(at).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}

export const DEVICE_WORDS: Record<LensDevice, string> = { phone: 'Phone', tablet: 'Tablet', desktop: 'Computer' };
/** "/pricing · Computer". */
export const pageName = (r: { path: string; device: LensDevice }): string => `${r.path} · ${DEVICE_WORDS[r.device]}`;
/** The reads and actions of the staff route: nothing else reaches the database. */
export const LENS_READS = ['lens_overview', 'lens_pages', 'lens_recordings', 'lens_recording', 'lens_snapshot', 'lens_heatmap', 'lens_frame', 'lens_live', 'lens_settings'] as const;
export const LENS_ACTIONS = ['lens_watch', 'lens_unwatch', 'lens_settings_set'] as const;
