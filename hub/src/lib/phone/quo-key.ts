import { LINE_WORDS, type LineState } from './line-check.ts';

// The Quo key the owner pastes on Phone (0059): checked first, kept only when its account holds our number, then connected at once.
// What touches Quo and the database is given, so it is unit tested. No message and no log ever carries the key.
export const QUO_KEY_AAD = 'quo-api-key';
export interface KeySteps {
  check: () => Promise<LineState | 'no_line'>;
  save: () => Promise<void>;
  connect: () => Promise<{ ok: true } | { ok: false; message: string }>;
}
export async function keepQuoKey(o: KeySteps): Promise<{ ok: boolean; message: string }> {
  const state = await o.check();
  if (state === 'no_line') return { ok: false, message: 'Not saved. Set up the line first (its number).' };
  if (state === 'other_account') return { ok: false, message: 'This key belongs to another Quo account: it does not hold the shared number. It is not saved.' };
  if (state === 'key_refused') return { ok: false, message: 'Quo refused this key. It is not saved.' };
  if (state === 'no_answer') return { ok: false, message: `${LINE_WORDS.no_answer} The key is not saved.` };
  await o.save();
  const c = await o.connect();
  return { ok: true, message: c.ok ? 'This key holds the shared number. It is saved and Quo is connected.' : `This key holds the shared number and is saved. Quo is not connected yet: ${c.message} The hub tries again by itself.` };
}
