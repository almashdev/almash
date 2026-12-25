// "Good to go" or "Not yet" before a rental, a stay or a job starts (kit 0.75.0, REQ-112; reference platform REQ-1367, 1390).
// The brand writes the lines from its own facts, best in the database so that the page, the phone app and the rule that
// refuses the start read one list. This file counts them and says it in words; no React, so tests and the phone app use it.

export interface ReadyLine {
  key: string;
  label: string;
  done: boolean;
  /** what to do about it, in one sentence. Shown while it is not done. */
  hint?: string | null;
  /** where it is done: a page of the site, or a place on this page (#sign) */
  href?: string | null;
  /** the word on the button (default Open) */
  act?: string | null;
  /** somebody else has to do it: no button, their name stands beside it ("the renter", "Support") */
  who?: string | null;
  /** worth doing and not needed to start */
  optional?: boolean;
}
export interface ReadyState { good: boolean; title: string; line: string; missing: ReadyLine[]; extra: ReadyLine[]; done: ReadyLine[] }

/** `what` is the start in the brand's words: "the pickup", "check-in", "this job". */
export function readyState(lines: readonly ReadyLine[], what: string): ReadyState {
  const missing = lines.filter((l) => !l.done && !l.optional), extra = lines.filter((l) => !l.done && l.optional), done = lines.filter((l) => l.done);
  const good = missing.length === 0;
  return { good, missing, extra, done,
    title: good ? 'Good to go' : 'Not yet',
    line: good ? `Everything is ready for ${what}.` : missing.length === 1 ? `One thing is left before ${what}.` : `${missing.length} things are left before ${what}.` };
}

/** The sentence a refused start gives: what is missing, in the words of the list. */
export const readyRefusal = (lines: readonly ReadyLine[], what: string) => {
  const s = readyState(lines, what);
  return s.good ? null : `${s.line} ${s.missing.map((l) => l.label).join(', ')}.`;
};
