import { useRef } from 'react';
import { cleanContact, reachable } from "./model.js";
/** One for the app. The calls go out one at a time, so a save on its way can never arrive after "sent". */
export function createUnsent(d) {
    let line = Promise.resolve();
    const next = (job) => (line = line.then(job).catch(() => undefined));
    const known = async (body) => { const mark = await d.read(); return mark ? d.post({ mark, ...body }) : undefined; }; // a phone with no mark sent nothing
    return {
        typed: (form, about, raw) => next(async () => {
            const c = cleanContact(raw);
            if (!reachable(c) || (await d.allowed?.()) === false)
                return;
            let mark = await d.read();
            if (!mark) {
                mark = d.id();
                await d.keep(mark);
            }
            return d.post({ mark, op: 'typed', form, about, ...c });
        }),
        sent: (form) => next(() => known({ op: 'sent', form })),
        forget: () => next(() => known({ op: 'forget' })),
        // the screen of one item stayed open (supplier-leads): a phone with no mark gets one only for a signed-in person
        look: (about, signedIn) => next(async () => {
            if ((await d.allowed?.()) === false)
                return;
            let mark = await d.read();
            if (!mark) {
                if (!signedIn)
                    return;
                mark = d.id();
                await d.keep(mark);
            }
            return d.post({ mark, op: 'look', about });
        })
    };
}
/** In a form: `left` is the `onBlur` of its name, email and phone fields, `sent` goes where the send worked. */
export function useUnsentForm(u, form, about, values) {
    const last = useRef('');
    return {
        left: () => { const key = JSON.stringify(cleanContact(values)); if (key !== last.current) {
            last.current = key;
            void u.typed(form, about, values);
        } },
        sent: () => { last.current = ''; void u.sent(form); }
    };
}
