/** What a form shows after its saved values changed: a field nobody typed in takes the new value, a typed one stays. Pure, tested. */
export function followSaved(was, next, typed) {
    return Object.fromEntries(Object.entries(next).map(([k, x]) => [k, k in was && typed[k] !== was[k] ? typed[k] : x]));
}
/** What a form shows once it was sent and its page was read again: every field takes the page's value, so a sent message leaves its box and is not sent twice.
 *  Words typed after the press stay. A form that asks for something more now (a code after the email) keeps all that was typed. */
export function afterSent(sent, next, typed) {
    return Object.keys(sent).join() === Object.keys(next).join() ? followSaved(sent, next, typed) : typed;
}
