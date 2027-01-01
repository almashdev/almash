import type { ReactNode } from 'react';
import Link from '../ui/Link.tsx';
import { owedDue, owedTotal, type OwedRow, type OwedWords } from './owed.ts';

/** The business's own class names; a part left out has none. */
export interface OwedLook { box?: string; head?: string; title?: string; total?: string; list?: string; row?: string; text?: string; name?: string; note?: string; due?: string; overdue?: string; how?: string; pay?: string }

/** Still to pay (REQ-112): every open amount with its own Pay button, and the total when there are two or more. Nothing owed: nothing is
 *  drawn. The amount shown is the database's; the server works it out again when Pay is pressed. */
export function OwedList<T extends OwedRow>({ rows, money, day, renderPay, look = {}, id = 'owed' }: OwedWords & { rows: readonly T[]; renderPay?: (row: T) => ReactNode; look?: OwedLook; id?: string }) {
  if (!rows.length) return null;
  const total = owedTotal(rows);
  return (
    <section id={id} className={look.box} aria-labelledby={`${id}-h`} data-testid="owed">
      <div className={look.head}><h2 id={`${id}-h`} className={look.title}>Still to pay</h2>{total ? <strong className={look.total} data-testid="owed-total">Total {money(total.cents, total.currency)}</strong> : null}</div>
      <ul className={look.list}>{rows.map((r) => (
        <li key={r.key} className={look.row} data-testid={`owed-${r.key}`} data-overdue={r.overdue || undefined}>
          <div className={look.text}>
            <p className={look.name}>{r.title}: {money(r.cents, r.currency)}</p>
            {r.note ? <p className={look.note}>{r.note}</p> : null}
            {owedDue(r, day) ? <p className={r.overdue ? look.overdue : look.due}>{owedDue(r, day)}</p> : null}
            {r.how ? <p className={look.how}>{r.how}</p> : null}
          </div>
          {r.how ? null : r.href ? <Link className={look.pay} href={r.href} prefetch={false}>Pay {money(r.cents, r.currency)}</Link> : renderPay?.(r)}
        </li>))}</ul>
    </section>
  );
}
