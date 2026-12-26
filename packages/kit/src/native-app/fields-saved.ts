/** What a form shows after its saved values changed: a field nobody typed in takes the new value, a typed one stays. A box with
 *  no saved value of its own (a new row at the end of a form) is in neither list: its words stay too. Pure, tested. */
export function followSaved<T extends Record<string, unknown>>(was: T, next: T, typed: T): T {
  const own = Object.entries(typed).filter(([k]) => !(k in was) && !(k in next));
  return Object.fromEntries([...own, ...Object.entries(next).map(([k, x]) => [k, k in was && typed[k] !== was[k] ? typed[k] : x])]) as T;
}

/** What a form shows once it was sent and its page was read again: every field takes the page's value, so a sent message leaves its box and is not sent twice.
 *  Words typed after the press stay. A form that asks for something more now (a code after the email) keeps all that was typed. */
export function afterSent<T extends Record<string, unknown>>(sent: T, next: T, typed: T): T {
  return Object.keys(sent).join() === Object.keys(next).join() ? followSaved(sent, next, typed) : typed;
}
