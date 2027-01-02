import Link from '../ui/Link.tsx';
import { asideRows } from './aside.ts';
import { CustomerButton, type CustomerSaid } from './CustomerButton.tsx';
import type { MailListLook, MailRow } from './MailList.tsx';

/** Emails that were set aside (REQ-150): why, who, what and when, newest first, with one button for the customer who was put there by mistake.
 *  rows: app.inbound_mail_list('aside').rows. `customer` is a server action over app.inbound_mail_customer. The words are shown as plain text. */
export function MailAside({ rows, time, customer, older, look = {}, empty = 'No email is set aside.' }: { rows: readonly MailRow[]; time: (iso: string) => string; customer: (id: string) => Promise<CustomerSaid>;
  /** the address of the next page, when there may be more (50 a page) */ older?: string; look?: MailListLook; empty?: string }) {
  if (!rows.length) return <p className={look.empty}>{empty}</p>;
  return <>
    <ul className={look.list} data-testid="mail-aside">{asideRows(rows).map((m) => (
      <li key={m.id} className={look.row}>
        <p className={look.warn}>{m.reason}</p>
        <p className={look.title} style={{ overflowWrap: 'anywhere' }}>{m.subject}</p>
        <p className={look.note} style={{ overflowWrap: 'anywhere' }}>{[m.from, time(m.at)].join(' \u00b7 ')}</p>
        {m.button ? <><details><summary>Read</summary><p className={look.body} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p></details>
          <CustomerButton id={m.id} customer={customer} className={look.main} note={look.note} /></> : null}
      </li>))}</ul>
    {older ? <p className={look.note}><Link href={older}>Older emails</Link></p> : null}
  </>;
}
