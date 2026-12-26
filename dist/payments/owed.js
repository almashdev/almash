/** The total over the list: only for two rows or more, and only in one currency. */
export function owedTotal(rows) {
    if (rows.length < 2 || new Set(rows.map((r) => (r.currency ?? '').toLowerCase())).size > 1)
        return null;
    return { cents: rows.reduce((n, r) => n + r.cents, 0), ...(rows[0].currency ? { currency: rows[0].currency } : {}) };
}
/** "Due Jan 5" or "Overdue since Jan 5"; empty without a day. `day` is the business's own way to write a day. */
export const owedDue = (r, day) => (r.dueOn ? `${r.overdue ? 'Overdue since' : 'Due'} ${day(r.dueOn)}` : r.overdue ? 'Overdue' : '');
/** The same list as blocks of a view document. `to` gives where the Pay button of a row goes (an app route or https). */
export function owedBlocks(rows, o) {
    if (!rows.length)
        return [];
    const total = owedTotal(rows);
    return [{ t: 'panel', tone: 'warn', title: total ? `Still to pay: ${o.money(total.cents, total.currency)}` : 'Still to pay', blocks: rows.flatMap((r) => {
                const small = [r.note, owedDue(r, o.day), r.how].filter(Boolean).join('\n');
                return [{ t: 'p', text: `${r.title}: ${o.money(r.cents, r.currency)}` }, ...(small ? [{ t: 'quiet', text: small }] : []),
                    ...(r.how ? [] : [{ t: 'button', label: `Pay ${o.money(r.cents, r.currency)}`, kind: 'primary', to: o.to(r) }])];
            }) }];
}
