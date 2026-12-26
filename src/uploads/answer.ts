import { Refused, type Result, type Words } from './core.ts';

/**
 * A route's answer to a file, for the website and the app: { ok: true, ... } is the result ({ ok: true, data } gives data), a
 * refusal is shown in the server's own words, and a busy server (429, 5xx) is tried again. A page instead of an answer is a refusal.
 */
export function readAnswer(status: number, text: string, words: Pick<Words, 'refused' | 'signIn'>): Result {
  if (status === 0 || status === 408 || status === 425 || status === 429 || status >= 500) throw new Error('busy');
  let j: Record<string, unknown> | null = null;
  try { const v: unknown = JSON.parse(text); if (v && typeof v === 'object') j = v as Record<string, unknown>; } catch { /* not an answer */ }
  if (status < 300 && j && j.ok !== false && !j.error) return j.data && typeof j.data === 'object' ? j.data as Result : j;
  // "Only the crew can add photos." is for the person; "not_allowed" is not
  const said = [j?.message, j?.error].find((x): x is string => typeof x === 'string' && x.includes(' '));
  throw new Refused(said ?? (status === 401 ? words.signIn : words.refused));
}
