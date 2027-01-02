import Link from '../ui/Link.tsx';

/** app.inbound_mail_list(...) and app.inbound_mail_of(...) */
export interface MailRow { id: string; from: string; name: string | null; to: string; subject: string; body: string; at: string; proven: boolean; known: boolean; status: string; number: string | null; url: string | null; /** why it was set aside (sql/mail-aside) */ why?: string | null }
export interface MailListLook { list?: string; row?: string; title?: string; note?: string; warn?: string; body?: string; form?: string; field?: string; main?: string; plain?: string; empty?: string }

/** Emails that arrived (REQ-112). With `file`, a person can tie each to an order or put it aside. The words are shown as plain text. */
export function MailList({ rows, time, file, example, look = {}, empty = 'No emails here.' }: { rows: readonly MailRow[]; time: (iso: string) => string; file?: (form: FormData) => void | Promise<void>; /** how a number looks, shown in the box */ example?: string; look?: MailListLook; empty?: string }) {
  if (!rows.length) return <p className={look.empty}>{empty}</p>;
  return (
    <ul className={look.list} data-testid="mail-list">{rows.map((m) => (
      <li key={m.id} className={look.row}>
        <p className={look.title}>{m.subject || 'No subject'}</p>
        <p className={look.note}>{[m.name && m.name !== m.from ? `${m.name}, ${m.from}` : m.from, time(m.at)].join(' \u00b7 ')}{m.url ? <> {'\u00b7'} <Link href={m.url} prefetch={false}>{m.number ?? 'Open'}</Link></> : null}</p>
        {m.known && m.proven ? null : <p className={look.warn}>{m.known ? 'Not proven to be from this address.' : 'We do not know this address.'}</p>}
        <details><summary>Read</summary><p className={look.body} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p></details>
        {file ? <div className={look.form}>
          <form action={file}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="do" value="file" /><label>Number <input name="number" required maxLength={40} placeholder={example} className={look.field} /></label><button type="submit" className={look.main}>File</button></form>
          {m.status === 'waiting' ? <form action={file}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="do" value="aside" /><button type="submit" className={look.plain}>Put aside</button></form> : null}
        </div> : null}
      </li>))}</ul>
  );
}
