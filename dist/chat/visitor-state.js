export const CHAT_WORDS = {
    open: 'Chat', close: 'Close', send: 'Send', save: 'Save', person: 'Talk to a person', yours: 'Your message', waiting: 'A team member will join soon.',
    closed: 'This chat is closed. Write a message to start again.', unavailable: 'Chat is not available right now. Please try again in a moment.', notSent: 'Your message did not send. Please try again.',
    contact: 'Phone or email, in case we get cut off', contactEmail: 'Your email, in case we get cut off', badContact: 'That did not look like a phone number or an email.', badEmail: 'That did not look like an email.'
};
export const emptyChat = (token = null) => ({ token, msgs: [], status: 'ai', agent: null, typing: false, hasContact: false, last: 0, unread: 0 });
export const isChatToken = (t) => !!t && /^[0-9a-f]{64}$/.test(t);
/** Fold an answer in: new messages only, the unread count while the chat is closed. A chat the server no longer knows is forgotten. */
export function mergeChat(s, p, open) {
    if (!p.ok)
        return p.error === 'not_found' ? emptyChat() : s;
    const base = { ...s, status: p.status ?? s.status, agent: p.agent ?? null, typing: Boolean(p.staff_typing), hasContact: p.has_contact ?? s.hasContact };
    const fresh = (p.messages ?? []).filter((m) => m.id > s.last);
    if (!fresh.length)
        return base;
    return { ...base, last: Math.max(...fresh.map((m) => m.id)), msgs: [...s.msgs.filter((m) => m.id > 0), ...fresh], unread: open ? 0 : s.unread + fresh.filter((m) => m.sender !== 'visitor').length };
}
/** The visitor's words show at once, under a number below zero until the server has them. */
export const withMine = (s, body) => ({ ...s, msgs: [...s.msgs, { id: -Date.now(), sender: 'visitor', body }] });
/** Words that did not go out leave the list: they go back to the box. */
export const withoutMine = (s) => ({ ...s, msgs: s.msgs.filter((m) => m.id > 0) });
export const shownMessages = (msgs) => msgs.filter((m) => m.sender !== 'system');
/** The contact box shows once the two have spoken and we have no way to reach the visitor. */
export const askContact = (s) => !s.hasContact && !!s.token && s.msgs.length > 1;
export const contactBody = (v, emailOnly = false) => (emailOnly || v.includes('@') ? { email: v } : { phone: v });
/** Words such as "call me" hold no way to reach anyone: they are refused, so nobody waits for an answer that cannot come. */
export const isContact = (b) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email ?? '').trim()) || String(b.phone ?? '').replace(/\D/g, '').length >= 7;
export const chatTitle = (brand, agent) => (agent ? `${agent} from ${brand}` : brand);
