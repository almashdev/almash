import Link from '../ui/Link.tsx';

/** app.bank_receipt_list(p_staff) */
export interface BankReceiptData {
  by_itself: boolean; owner: boolean;
  waiting: { id: string; amount_cents: number; sender: string | null; memo: string | null; bank_reference: string | null; at: string; verified: boolean; deposited: boolean; why: string | null; item: string | null; number: string | null; url: string | null }[];
  open: { item: string; number: string; name: string | null; owed_cents: number }[];
  settled: { id: string; amount_cents: number; sender: string | null; item: string | null; status: string; how: string | null; note: string | null; extra_cents: number; at: string }[];
}
type Act = (form: FormData) => void | Promise<void>;
export interface BankReceiptsLook { box?: string; bar?: string; list?: string; row?: string; title?: string; note?: string; warn?: string; form?: string; field?: string; main?: string; plain?: string }

/** The e-Transfers that arrived (REQ-112): what waits for a person with the likely order chosen, what was settled, and the owner's switch. */
export function BankReceipts({ data, money, time, settle, setSwitch, look = {} }: { data: BankReceiptData; money: (cents: number) => string; time: (iso: string) => string; settle: Act; setSwitch: Act; look?: BankReceiptsLook }) {
  return (
    <section className={look.box} data-testid="bank-receipts">
      <div className={look.bar}>
        <p>{data.by_itself ? 'Proven e-Transfers are recorded by themselves. You get a To do only when the site and its AI cannot place one.' : 'Every e-Transfer waits for a person.'}</p>
        {data.owner ? <form action={setSwitch}><input type="hidden" name="on" value={data.by_itself ? '' : 'on'} /><button type="submit" className={look.plain}>{data.by_itself ? 'Stop recording by itself' : 'Record proven ones by itself'}</button></form> : null}
      </div>
      {data.waiting.length ? <ul className={look.list}>{data.waiting.map((r) => (
        <li key={r.id} data-row={r.id} className={look.row} data-testid="bank-receipt">
          <p className={look.title}>{money(r.amount_cents)}{r.sender ? ` from ${r.sender}` : ''}</p>
          <p className={look.note}>{[time(r.at), r.memo ? `Message: ${r.memo}` : 'No message', r.bank_reference].filter(Boolean).join(' \u00b7 ')}</p>
          {r.why ? <p className={r.verified ? look.note : look.warn}>{r.why}{r.verified ? '' : ' Check the bank account first.'}</p> : null}
          <form action={settle} className={look.form}>
            <input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="record" />
            <label>For <select name="item" required defaultValue={r.item ?? ''} className={look.field}>
              <option value="" disabled>Choose what it pays</option>
              {data.open.map((o) => <option key={o.item} value={o.item}>{[o.number, o.name, `${money(o.owed_cents)} owed`].filter(Boolean).join(', ')}</option>)}
            </select></label>
            <button type="submit" className={look.main}>Record {money(r.amount_cents)}</button>
            {r.url ? <Link href={r.url} prefetch={false} className={look.plain}>Open {r.number}</Link> : null}
          </form>
          <details><summary>Close it without recording</summary>
            <form action={settle} className={look.form}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="ignore" />
              <label>Why <input name="note" required minLength={3} maxLength={500} className={look.field} /></label><button type="submit" className={look.plain}>Close</button></form>
          </details>
        </li>))}</ul> : <p className={look.note}>No e-Transfer waits.</p>}
      {data.settled.length ? <details><summary>Settled ({data.settled.length})</summary><ul className={look.list}>{data.settled.map((r) => (
        <li key={r.id} data-row={r.id} className={look.row}><p>{money(r.amount_cents)}{r.sender ? ` from ${r.sender}` : ''}: {r.status === 'recorded' ? `recorded, ${r.how}` : 'closed'}</p><p className={look.note}>{[time(r.at), r.extra_cents ? `${money(r.extra_cents)} more than was owed` : '', r.note].filter(Boolean).join(' \u00b7 ')}</p></li>))}</ul></details> : null}
    </section>
  );
}
