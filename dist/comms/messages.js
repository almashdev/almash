// Texts on the shared line: ONE thread per phone number, signed with a person's name. A text a business sends carries that
// business's name after the person's (owner rule 2026-11-25: every message is in the sending business's own branding); a
// text to a caller no business knows yet is signed with the name only. Business is a tag on a lead/job/note, not on the thread. STOP opts the number out of all MARKETING texts from every business;
// transactional texts about an open job or booking still go through.
export const isStop = (body) => ['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit'].includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));
export const isStart = (body) => ['start', 'unstop'].includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));
/** STOP or START changes the number's one thread; nothing else. */
export function applyKeyword(threads, phone, body) {
    const flip = isStop(body) ? true : isStart(body) ? false : null;
    return threads.map((t) => (flip !== null && t.phone === phone ? { ...t, marketingOptOut: flip } : t));
}
/** The text signed with the sender's name and, when a business sends it, that business's name. Marketing adds the stop line. */
export function composeText(body, signer, kind, brand) {
    const parts = [body.trim(), `- ${signer}${brand?.trim() ? `, ${brand.trim()}` : ''}`];
    if (kind === 'marketing')
        parts.push('Reply STOP to stop marketing texts.');
    return parts.join('\n');
}
/** Marketing needs consent for that business and no STOP. Transactional goes through when it is about an open job/booking, even after STOP. */
export function maySend(thread, kind, o) {
    if (kind === 'marketing')
        return thread?.marketingOptOut ? { ok: false, reason: 'opted_out' } : o.marketingConsent ? { ok: true } : { ok: false, reason: 'no_consent' };
    return o.aboutOpenItem ? { ok: true } : { ok: false, reason: 'no_open_item' };
}
export const inbox = (threads) => [...threads].sort((a, b) => b.lastAt - a.lastAt);
export const unreadTotal = (threads) => threads.reduce((n, t) => n + t.unread, 0);
