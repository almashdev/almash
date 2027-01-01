import type { MailRow } from './MailList.tsx';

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
  id: m.id, reason: asideReason(m), from: m.name && m.name !== m.from ? `${m.name}, ${m.from}` : m.from, subject: m.subject || 'No subject', at: m.at, body: m.body, button: maybeCustomer(m) ? CUSTOMER_BUTTON : null }));
