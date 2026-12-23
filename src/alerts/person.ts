// Alerts about one person that come back to back are one card with a line for each (time, what), not separate blobs; a hot
// visitor alert shows its score out of 100, a colour band and the reasons (REQ-112, reference platform REQ-1247 and 1248).
// Pure functions: the page, the native views and the tests share them.
export interface FeedAlert {
  id: string; title: string; url: string; created_at: string; tier?: string; code?: string | null; body?: string | null; read_at?: string | null; seen?: boolean;
  /** who or what it is about, when the brand's query says so; else the record its address opens */
  entity?: string | null; entity_id?: string | null;
}
export interface AlertGroup extends FeedAlert { lines: FeedAlert[]; unread: boolean }

const WITHIN_MS = 30 * 60_000;
export const isUnread = (x: FeedAlert) => (x.seen === undefined ? !x.read_at : !x.seen);
export const isHot = (x: FeedAlert) => /hot_visitor|visitor_hot/.test(x.code ?? '') || /^Score \d{1,3}\b/.test(x.body ?? '');

/** What an alert is about. An address that names no record (a list page, a count) is about nobody, so it is never joined. */
export function aboutOf(x: FeedAlert): string | null {
  if (x.entity && x.entity_id) return `${x.entity}:${x.entity_id}`;
  const [path = '', rest = ''] = x.url.split('#')[0]!.split(/\?(.*)/s);
  return /(^|&)(?!(range|page|days?|from|to|sort|limit|tab)=)\w+=[^&]*\d/.test(rest) || path.split('/').some((s) => /\d/.test(s)) ? `url:${path}?${rest}` : null;
}

/** Alerts about the same person (no gap over 30 minutes between two) become one card, lines oldest first. The newest gives the
 *  card its title and address; one unread or urgent line makes the card so. Newest first in, newest first out. */
export function groupPerson(items: readonly FeedAlert[]): AlertGroup[] {
  const out: AlertGroup[] = [], open = new Map<string, AlertGroup>();
  for (const x of items) {
    const k = aboutOf(x), g = k ? open.get(k) : undefined;
    if (g && Date.parse(g.lines[g.lines.length - 1]!.created_at) - Date.parse(x.created_at) <= WITHIN_MS) {
      g.lines.push(x);
      g.unread ||= isUnread(x);
      if (x.tier === 'urgent') g.tier = 'urgent';
      continue;
    }
    const n: AlertGroup = { ...x, lines: [x], unread: isUnread(x) };
    out.push(n);
    if (k) open.set(k, n);
  }
  for (const g of out) g.lines.reverse();
  return out;
}

export type HotTone = 'blazing' | 'hot' | 'warm' | 'cold';
export const TONE_WORDS: Record<HotTone, string> = { blazing: 'Very hot', hot: 'Hot', warm: 'Warm', cold: 'Cold' };
/** The colour band of a score out of 100: 80 and over is very hot. */
export function hotTone(score: number, hot = 60, warm = 30): HotTone {
  return score >= Math.max(80, hot) ? 'blazing' : score >= hot ? 'hot' : score >= warm ? 'warm' : 'cold';
}
/** The score and the reasons of a hot visitor alert, from the body app.hot_reasons writes ("Score 82: Tapped to call; Asked for
 *  a price"); null for any other alert and for one raised before the score was kept. */
export function hotOf(x: FeedAlert): { score: number; tone: HotTone; reasons: string[] } | null {
  const m = isHot(x) ? /^Score (\d{1,3})(?::\s*(.*))?$/s.exec(x.body ?? '') : null;
  if (!m) return null;
  const score = Math.min(100, Number(m[1]));
  return { score, tone: hotTone(score), reasons: (m[2] ?? '').split(';').map((s) => s.trim()).filter(Boolean) };
}
