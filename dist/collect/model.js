const needs = ['no way to write', 'not sent', 'no answer', 'a person looks at it', 'waits for our answer'];
/** A person has to do something: these come first. */
export const needsPerson = (r) => needs.includes(r.state);
export const askOrder = (rows) => [...rows].sort((a, b) => Number(needsPerson(b)) - Number(needsPerson(a)) || b.cents - a.cents);
/** What happens next, in one short line. While the site owns the reminders no day is promised here. */
export function askNext(r, p, w) {
    switch (r.state) {
        case 'no way to write': return 'No phone or email works. Call them.';
        case 'no answer': return `No answer after ${r.asks} requests. Call them.`;
        case 'not sent': return 'The request did not go out. Look at it.';
        case 'a person looks at it': return 'A person looks at it now.';
        case 'waits for our answer': return 'They wrote. Answer them first.';
        case 'with an agent': return 'The agent works on it now.';
        default:
    }
    if (r.promised && r.state === 'promised')
        return `They pay by ${w.day(r.promised)}.`;
    if (p.owner === 'site')
        return 'The site sends its own reminders.';
    if (r.state === 'done today')
        return 'Asked today.';
    return r.state === 'due' || !r.due_at ? 'Asked next.' : `Next request ${w.day(r.due_at)}.`;
}
export const askCount = (r, max, w) => (r.asks ? `Asked ${r.asks} of ${max} times${r.last_ask ? `, last ${w.day(r.last_ask)}` : ''}` : 'Not asked yet');
/** The reason starts with a capital and ends like a sentence. */
export const heldWhy = (h) => { const t = h.stop ? `Do not chase: ${h.stop.why}` : h.why; return `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}`; };
export const doubtWords = (d, w) => `The sending of the evidence broke off. Look at the card company.${d.due_at ? ` Deadline ${w.day(d.due_at)}.` : ''}`;
export const totalOwed = (rows) => rows.reduce((n, r) => n + r.cents, 0);
export const ownerWords = (p) => (p.owner === 'agent' ? 'The finance agent asks.' : p.on ? 'The agent is off, so the site sends its own reminders.' : 'The site sends its own reminders.');
/** What a sum is made of, as blocks of a view document: under the amount on the pay screen of the phone app. Nothing when it cannot be shown. */
export function owedLineBlocks(lines, w) {
    return lines?.length ? [{ t: 'h3', text: 'What this is for' }, { t: 'kv', rows: lines.map((l) => [l.label, w.money(l.cents)]) }] : [];
}
/** The page of staff in the phone app. `to` opens one person (collectPersonBlocks). */
export function collectBlocks(p, w) {
    return [
        { t: 'stats', items: [{ label: 'Owed now', value: w.money(totalOwed(p.asked)) }, { label: 'Needs a person', value: String(p.asked.filter(needsPerson).length) }] },
        { t: 'quiet', text: ownerWords(p) },
        ...p.disputes.map((d) => ({ t: 'panel', title: `Card dispute ${d.number ?? d.id}: ${w.money(d.cents)}`, blocks: [{ t: 'p', text: doubtWords(d, w) }, ...[[true, 'It went out'], [false, 'It did not go out']].map(([sent, label]) => ({ t: 'button', label, act: { act: 'collect_dispute', label, params: { dispute: d.id, sent } } }))] })),
        { t: 'list', title: 'Who owes', empty: 'Nobody owes anything now.', items: askOrder(p.asked).map((r) => ({ id: r.person, title: r.name ?? r.numbers, detail: `${r.numbers}\n${askNext(r, p, w)}`, trailing: w.money(r.cents), ...(needsPerson(r) ? { badge: { text: 'To do', tone: 'warn' } } : {}), to: w.to(r.person) })) },
        ...(p.held.length ? [{ t: 'list', title: 'Not asked', items: p.held.map((h) => ({ id: h.item, title: h.name ?? h.number, detail: `${h.number}\n${heldWhy(h)}`, trailing: w.money(h.cents), to: w.to(h.person) })) }] : []),
    ];
}
/** One person in the phone app. The acts are the bodies of collectAction: collect_stop, collect_resume, collect_owed (and collect_dispute on the list). Null: nothing is owed any more. */
export function collectPersonBlocks(p, person, w) {
    const r = p.asked.find((x) => x.person === person), held = p.held.filter((h) => h.person === person);
    if (!r && !held.length)
        return null;
    return [
        ...(r ? [{ t: 'h2', text: `${r.name ?? r.numbers}: ${w.money(r.cents)}` }, { t: 'p', text: askNext(r, p, w) }, { t: 'kv', rows: [['For', r.numbers], ['Requests', askCount(r, p.max_asks, w)]] },
            { t: 'form', id: 'stop', fields: [{ id: 'why', kind: 'text', label: 'Why should nobody ask?', required: true }], submit: { act: 'collect_stop', label: 'Stop asking', kind: 'quiet', params: { person } } }] : []),
        ...held.flatMap((h) => [{ t: 'panel', title: `${h.number}: ${w.money(h.cents)}`, blocks: [{ t: 'p', text: heldWhy(h) }, ...(h.stop ? [{ t: 'button', label: 'Ask again', act: { act: 'collect_resume', label: 'Ask again', params: { id: h.stop.id } } }] : []), ...(h.gave_back ? [{ t: 'button', label: 'It is owed', act: { act: 'collect_owed', label: 'It is owed', params: { item: h.item, gave_back: h.gave_back } } }] : [])] }]),
    ];
}
