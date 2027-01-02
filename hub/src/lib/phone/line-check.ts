import { quoE164 } from '../../../../packages/kit/src/comms/quo.ts';

// Does the Quo account of our key hold our number (0059, REQ-018)? Almash and CarmaCars have separate Quo accounts: a key of any
// other account must connect nothing, send nothing and save no contact. Pure but for what it is given, so it is unit tested.
export type LineState = 'held' | 'other_account' | 'key_refused' | 'no_answer';
export interface LineCheck { state: LineState; /** Quo's ids of our numbers */ ids: string[] }

export async function checkLine(lines: readonly string[], list: () => Promise<Array<{ id: string; number: string }>>): Promise<LineCheck> {
  let all: Array<{ id: string; number: string }>;
  try { all = await list(); } catch (e) {
    return { state: [401, 403].includes((e as { status?: number }).status ?? 0) ? 'key_refused' : 'no_answer', ids: [] };
  }
  const ids = lines.map((l) => all.find((n) => quoE164(n.number) === l)?.id).filter((x): x is string => !!x);
  return lines.length > 0 && ids.length === lines.length ? { state: 'held', ids } : { state: 'other_account', ids: [] };
}

/** How long an answer is used: a good one half an hour, Quo's silence one minute, a wrong key five. */
export const lineCheckFor = (s: LineState): number => ({ held: 30, no_answer: 1, other_account: 5, key_refused: 5 })[s] * 60_000;

export const LINE_WORDS: Record<Exclude<LineState, 'held'>, string> = {
  other_account: 'The Quo key belongs to an account that does not hold our number. Use a key of the Almash workspace, or correct the number on Phone.',
  key_refused: 'Quo refused our key. Make a new one (Quo, Settings, API) and paste it on Phone.',
  no_answer: 'Quo could not be reached. Try again in a minute.'
};
