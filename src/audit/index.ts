// The audit log in plain words, for every business, on the site and in the app. A business adds its own whole sentences as the third argument: "staff_do" on "quote_send" reads "Quote sent".
const DONE: Record<string, string> = { save: 'saved', add: 'added', set: 'changed', send: 'sent', pay: 'paid', sign: 'signed', archive: 'archived', withdraw: 'withdrawn', merge: 'merged', assign: 'assigned', adjust: 'adjusted',
  remove: 'removed', revoke: 'revoked', publish: 'published', close: 'closed', end: 'ended', link: 'link made', import: 'imported', answer: 'answered', ask: 'asked', hold: 'hold changed', finalise: 'finalised', upload: 'uploaded', make: 'made', update: 'changed',
  act: 'changed', do: 'changed', watch: 'watched', unwatch: 'no longer watched', later: 'put off', call_log: 'call noted', connect: 'connected', disconnect: 'disconnected' };
const WHOLE: Record<string, string> = { sign_in: 'Signed in', investor_sign_in: 'Investor signed in', reply_do: 'Conversation answered', todo_act: 'To do changed', 'todo.done': 'To do done', 'todo.later': 'To do put off', staff_agreement_sign: 'Staff agreement signed',
  notify_save: 'Alert choices saved', 'esign.signed': 'Document signed', heal_do: 'Self-healing used', sign_doc_new: 'Document to sign uploaded', sign_doc_save: 'Document to sign changed', sign_doc_send: 'Document sent to be signed', sign_doc_act: 'Document to sign followed up', sourcing_item_save: 'Item to compare prices for saved', sourcing_supplier_save: 'Supplier saved', sourcing_quote_save: 'Supplier price saved', sourcing_quote_confirm: 'Supplier price confirmed', sourcing_quote_aside: 'Supplier price set aside', leads_bulk: 'Several leads changed', chat_do: 'Live chat used', staff_access_do: 'Staff access changed', agents_do: 'AI staff changed', lens_watch: 'Visitor watched', lens_unwatch: 'Visitor no longer watched', lens_settings_set: 'Visitor settings changed', staff_app_sign_in: 'Signed in to the app', agent_undo: 'AI staff work undone', agent_todo: 'To do given to the AI staff', agent_forget: 'AI staff note removed', agent_spend: 'Advertising spend noted', release_seen_mark: "What's new read", bank_receipt_settle: 'e-Transfer from the bank settled' };
/** A door's name says less than what it did. */
const DOOR = /^(staff|admin|ops|finance)_do$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-|^[0-9a-f]{40,}$/;
/** Who did it: a name from the database, or a plain word when nobody has that id any more. */
export const auditWho = (actor: string) => ({ tick: 'The system', system: 'The system', 'break-glass': 'Emergency sign-in' })[actor]
  ?? (/^[a-z]+:[0-9a-f]{8}-/.test(actor) ? `Former ${actor.split(':')[0]}` : ID.test(actor) ? 'No longer here' : actor.charAt(0).toUpperCase() + actor.slice(1));
export function auditWords(action: string, subject: string | null, own: Record<string, string> = {}): { what: string; on: string } {
  const door = DOOR.test(action) && !!subject, code = door ? subject! : action;
  const say = () => {
    const hub = code.startsWith('hub:'), parts = code.replace(/^hub:/, '').split(/[._]/), two = parts.slice(-2).join('_'), n = DONE[two] ? 2 : 1, end = DONE[parts.slice(-n).join('_')];
    const text = (end && parts.length > n ? [...parts.slice(0, -n), end] : parts).join(' ').replace(/\btodo\b/, 'to do').replace(/\bgsc\b/, 'Search Console');
    return text.charAt(0).toUpperCase() + text.slice(1) + (hub ? ', from the hub' : '');
  };
  const on = door || !subject || ID.test(subject) ? '' : /^[a-z][a-z_.]*$/.test(subject) ? subject.replace(/[._]/g, ' ') : subject;
  return { what: own[code] ?? WHOLE[code] ?? say(), on: action === 'sign_in' && on === 'sso' ? 'Almash hub' : on };
}
/** Not worth a line: a person who closed the What's new window. */
export const auditQuiet = (action: string, subject: string | null): boolean => [action, subject].some((c) => /^(release|news)_seen_mark$/.test(c ?? ''));
