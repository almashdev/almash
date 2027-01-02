import 'server-only';
import { call } from '../db/repo.ts';
import { open } from '../crypto/enc.ts';
import { env } from './env.ts';
import { QUO_KEY_AAD } from '../phone/quo-key.ts';
import { listNumbers, QuoError, sendText, type QuoOptions } from '../../../../packages/kit/src/comms/quo-api.ts';
import { checkLine, lineCheckFor, LINE_WORDS, type LineCheck } from '../phone/line-check.ts';

// The hub's Quo key: the one the owner saved on Phone (0059, sealed in the database), else QUO_API_KEY. No business ever holds it. HUB_QUO_FAKE=1 (tests and local runs, refused
// in production) sends nothing and answers as sent.
export const quoFake = (): boolean => process.env.HUB_QUO_FAKE === '1' && process.env.NODE_ENV !== 'production';
const SOURCE = 'almash-hub';
let saved: { at: number; key: string | null } | null = null;
/** After a save: this process reads it again now, any other copy of this module within a minute. */
export const forgetQuoKey = (): void => { saved = null; };
export async function quoOptions(): Promise<QuoOptions | null> {
  if (!saved || Date.now() - saved.at > 60_000) {
    const sealed = await call<string | null>('quo_api_key');
    let key: string | null = null;
    if (sealed) try { key = open(env.keyEnc(), Buffer.from(sealed, 'base64'), QUO_KEY_AAD).toString(); } catch { console.error('[hub] the saved Quo key cannot be opened: paste it again on Phone'); }
    saved = { at: Date.now(), key };
  }
  const key = saved.key ?? process.env.QUO_API_KEY?.trim();
  return key ? { key, source: SOURCE } : null;
}
/** A key that is not saved yet, to check it. */
export const quoOptionsFor = (key: string): QuoOptions => ({ key, source: SOURCE });

let seen: (LineCheck & { key: string; at: number }) | null = null;
/** Whether the key's Quo account holds these numbers (0059): every use of the key asks this first. `fresh`: not from memory. */
export async function lineCheck(o: QuoOptions, lines: readonly string[], fresh = false): Promise<LineCheck & { at: number }> {
  const key = `${o.key} ${lines.join()}`;
  if (fresh || !seen || seen.key !== key || Date.now() - seen.at > lineCheckFor(seen.state)) seen = { ...(await checkLine(lines, () => listNumbers(o))), key, at: Date.now() };
  return seen;
}

/** Quo's refusals in words a person can act on (CarmaCars src/server/phone.ts quoProblem). */
export function quoProblem(error: string): string {
  if (/Quo 402|prepaid credits/i.test(error)) return 'Not sent: the Quo account is out of credits. Top up Quo (Settings, Billing), then send again.';
  if (/Quo 429/i.test(error)) return 'Not sent: Quo asked us to slow down. Send again in a minute.';
  if (/Quo 40[13]\b/i.test(error)) return 'Not sent: Quo refused our key. Make a new one (Quo, Settings, API); the owner pastes it on Phone.';
  if (/Quo did not answer|Quo 5\d\d/i.test(error)) return 'Quo did not answer, so this text may or may not have gone. Look at the thread in Quo before you send it again.';
  return `Not sent: ${error || 'Quo refused it'}`.slice(0, 200);
}

export type TextSent = { ok: true; id: string } | { ok: false; error: string };
/** One text from the shared line (from: its number). */
export async function quoSendText(from: string, to: string, content: string): Promise<TextSent> {
  if (quoFake()) return { ok: true, id: `fake-${crypto.randomUUID()}` };
  const o = await quoOptions();
  if (!o) return { ok: false, error: 'The Quo key is not set.' };
  const line = await lineCheck(o, [from]);
  if (line.state !== 'held') return { ok: false, error: `Not sent: ${LINE_WORDS[line.state]}` };
  try {
    const r = await sendText(o, { from, to, content });
    return r.id ? { ok: true, id: r.id } : { ok: false, error: 'Quo answered without a message id.' };
  } catch (e) {
    return { ok: false, error: quoProblem(e instanceof QuoError ? e.message : 'Quo did not answer') };
  }
}
