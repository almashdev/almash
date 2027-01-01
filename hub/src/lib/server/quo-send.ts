import 'server-only';
import { QuoError, sendText, type QuoOptions } from '../../../../packages/kit/src/comms/quo-api.ts';

// The hub's Quo key (QUO_API_KEY, hub env only; no business ever holds it). HUB_QUO_FAKE=1 (tests and local runs, refused
// in production) sends nothing and answers as sent.
export const quoFake = (): boolean => process.env.HUB_QUO_FAKE === '1' && process.env.NODE_ENV !== 'production';
export function quoOptions(): QuoOptions | null {
  const key = process.env.QUO_API_KEY?.trim();
  return key ? { key, source: 'almash-hub' } : null;
}

/** Quo's refusals in words a person can act on (CarmaCars src/server/phone.ts quoProblem). */
export function quoProblem(error: string): string {
  if (/Quo 402|prepaid credits/i.test(error)) return 'Not sent: the Quo account is out of credits. Top up Quo (Settings, Billing), then send again.';
  if (/Quo 429/i.test(error)) return 'Not sent: Quo asked us to slow down. Send again in a minute.';
  if (/Quo 40[13]\b/i.test(error)) return 'Not sent: Quo refused our key. A new one is needed on the server (Quo, Settings, API).';
  if (/Quo did not answer|Quo 5\d\d/i.test(error)) return 'Quo did not answer, so this text may or may not have gone. Look at the thread in Quo before you send it again.';
  return `Not sent: ${error || 'Quo refused it'}`.slice(0, 200);
}

export type TextSent = { ok: true; id: string } | { ok: false; error: string };
/** One text from the shared line (from: its number). */
export async function quoSendText(from: string, to: string, content: string, fetcher?: typeof fetch): Promise<TextSent> {
  if (quoFake()) return { ok: true, id: `fake-${crypto.randomUUID()}` };
  const o = quoOptions();
  if (!o) return { ok: false, error: 'The phone provider key is not set.' };
  try {
    const r = await sendText({ ...o, fetch: fetcher }, { from, to, content });
    return r.id ? { ok: true, id: r.id } : { ok: false, error: 'Quo answered without a message id.' };
  } catch (e) {
    return { ok: false, error: quoProblem(e instanceof QuoError ? e.message : 'Quo did not answer') };
  }
}
