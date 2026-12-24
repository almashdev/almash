// REQ-112 (reference platform REQ-1281): an error in a brand app goes to the brand site's own error list, as a browser's do,
// so a failure on a phone is seen without anyone reporting it. The same error is sent once per run of the app, and at most
// ten. Pure, unit tested; the React Native side is rn/problem.tsx.
export interface ErrorReport { message: string; path: string; stack: string }
export const MAX_REPORTS = 10;
const mask = (s: string) => s.replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, '[email]').replace(/\d{6,}/g, '***');

/** What is sent for an error, or null when it was sent already or the run has sent enough. Ids and queries leave the address. */
export function errorReport(e: unknown, at: { path: string; version: string; platform: string; part?: string }, sent: Set<string>): ErrorReport | null {
  const err = e instanceof Error ? e : new Error(typeof e === 'string' ? e : 'Unknown error');
  const what = mask(err.message || err.name || 'Unknown error').slice(0, 300);
  const key = `${what}|${at.part ?? ''}`;
  if (sent.has(key) || sent.size >= MAX_REPORTS) return null;
  sent.add(key);
  const path = at.path.split(/[?#]/)[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id').replace(/\d{6,}/g, ':n');
  return { message: `App ${at.version} ${at.platform}: ${what}`, path: `/app${path.startsWith('/') ? path : `/${path}`}`.slice(0, 300), stack: mask(`${at.part ? `part ${at.part}\n` : ''}${err.stack ?? ''}`).slice(0, 4000) };
}
