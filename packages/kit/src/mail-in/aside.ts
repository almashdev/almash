import type { MailRow } from './MailList.tsx';
import { newWords } from './sort.ts';

// Why an email was set aside, in plain words (REQ-150). The same words on the website and in the app.
export const ASIDE_WORDS: Readonly<Record<string, string>> = {
  automatic: 'Sent by a machine', code: 'A sign-in code', receipt: 'A receipt or a bill', bank: 'From the bank', pitch: 'Somebody who sells to us', 'too many': 'More than 20 emails in one day from this address'
};
export const CUSTOMER_BUTTON = 'This is a customer';
export const asideReason = (m: Pick<MailRow, 'why' | 'status'>): string => (m.why ? ASIDE_WORDS[m.why] ?? 'Set aside' : m.status === 'system' ? ASIDE_WORDS.automatic! : 'Put aside by a person');
/** A sign-in code or a bank notice has nobody to answer: the database refuses it too. */
export const maybeCustomer = (m: Pick<MailRow, 'why'>): boolean => m.why !== 'code' && m.why !== 'bank';

export interface AsideRow { id: string; reason: string; from: string; subject: string; at: string; body: string; /** the words of the button, or none */ button: string | null }
/** The list for an app's screen: app.inbound_mail_list('aside').rows as plain values, newest first as the database gives them. */
export const asideRows = (rows: readonly MailRow[]): AsideRow[] => rows.map((m) => ({
  id: m.id, reason: asideReason(m), from: m.name && m.name !== m.from ? `${m.name}, ${m.from}` : m.from, subject: m.subject || 'No subject', at: m.at, body: maybeCustomer(m) ? m.body : '', button: maybeCustomer(m) ? CUSTOMER_BUTTON : null }));

/** "This is a customer". `call` is app.inbound_mail_customer(p, staff) through the business's own door; the answer is the id of the lead. An
 *  older email has only its whole text: the earlier emails quoted in it are cut as the intake cuts them, and it is asked once more. */
export async function passMailOn(call: (p: { id: string; words?: string }) => Promise<unknown>, id: string): Promise<string> {
  type Said = { ok?: boolean; lead?: string; cut?: string };
  let r = (await call({ id })) as Said;
  if (typeof r.cut === 'string') r = (await call({ id, words: newWords(r.cut) })) as Said;
  if (!r.ok || !r.lead) throw new Error('The email was not passed on');
  return r.lead;
}
