import { joinDue } from "./combine.js";
import { emailProviderOrder, sesSend, streamOf } from "./ses.js";
export const MAX_ATTEMPTS = 6;
const BACKOFF_MIN = [1, 5, 30, 360, 360, 360];
export const retryDelayMs = (attempts) => (BACKOFF_MIN[Math.min(Math.max(attempts, 1), BACKOFF_MIN.length) - 1] ?? 360) * 60_000;
export const normalizeAddress = (a) => a.trim().toLowerCase();
/** Whether `now` falls inside the local quiet window (wraps midnight). */
export function inQuiet(now, q) {
    const local = new Date(now + q.offsetMinutes * 60_000);
    const h = local.getUTCHours() + local.getUTCMinutes() / 60;
    return q.from > q.until ? h >= q.from || h < q.until : h >= q.from && h < q.until;
}
/** RFC 8058 one-click unsubscribe headers. The URL must accept a POST with `List-Unsubscribe=One-Click`. */
export function unsubscribeHeaders(url, mailto) {
    return { 'List-Unsubscribe': mailto ? `<${url}>, <mailto:${mailto}>` : `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}
export const sesSender = (c, fetcher = fetch) => ({ send: (m) => sesSend(c, m, fetcher) });
/** A sender for tests and local development: records mail, never touches the network. */
export class FakeSender {
    sent = [];
    failWith = null;
    async send(m) { if (this.failWith)
        return this.failWith; this.sent.push(m); return { id: `fake-${this.sent.length}` }; }
}
export async function runOutbox(rows, from, senders, s) {
    const joined = joinDue(rows, s.now), one = await sendEach(joined.map((g) => g.row), from, senders, s);
    return joined.flatMap((g, i) => g.of.map((r) => ({ ...one[i], id: r.id })));
}
async function sendEach(rows, from, senders, s) {
    const out = [];
    let ses = s.sesUsedToday, n = 0;
    for (const r of rows) {
        const stream = streamOf(r.category);
        if (!stream) {
            out.push({ id: r.id, status: 'failed', error: 'the message has no known category, so it was not sent' });
            continue;
        }
        const to = normalizeAddress(r.to);
        if (s.suppressed.has(to) || (stream === 'marketing' && s.unsubscribed?.has(to))) {
            out.push({ id: r.id, status: 'suppressed' });
            continue;
        }
        if (r.sendAfter && r.sendAfter > s.now) {
            out.push({ id: r.id, status: 'held', reason: 'not_yet' });
            continue;
        }
        if (stream === 'marketing' && s.quiet && inQuiet(s.now, s.quiet)) {
            out.push({ id: r.id, status: 'held', reason: 'quiet_hours' });
            continue;
        }
        if (n >= (s.batch ?? 50)) {
            out.push({ id: r.id, status: 'held', reason: 'not_yet' });
            continue;
        }
        const order = emailProviderOrder({
            sesConfigured: !!senders.ses, sesEnabled: s.sesEnabled, sesLeft: s.sesDailyCap - ses, sesResting: s.sesResting, category: r.category
        });
        if (stream === 'marketing' && !r.unsubscribeUrl) {
            out.push({ id: r.id, status: 'failed', error: 'marketing mail needs an unsubscribe link' });
            continue;
        }
        if (!order.length) {
            out.push({ id: r.id, status: 'held', reason: 'no_provider' });
            continue;
        }
        if (stream === 'marketing' && s.mayLeave) {
            const may = await s.mayLeave(r.id).catch(() => null);
            if (may !== true) {
                out.push(may === false ? { id: r.id, status: 'suppressed' } : { id: r.id, status: 'held', reason: 'not_yet' });
                continue;
            }
        }
        const mail = { from, to: r.to, subject: r.subject, html: r.html, text: r.text, reply_to: r.replyTo, headers: stream === 'marketing' && r.unsubscribeUrl ? unsubscribeHeaders(r.unsubscribeUrl) : undefined };
        n++;
        let last = 'no provider tried';
        let done = false;
        for (const p of order) {
            const res = await senders.ses.send(mail);
            if ('id' in res) {
                ses++;
                out.push({ id: r.id, status: 'sent', provider: p, messageId: res.id });
                done = true;
                break;
            }
            last = res.error;
            if (res.kind === 'email')
                break; // this address is the problem; another provider will not help
        }
        if (done)
            continue;
        out.push(r.attempts + 1 >= MAX_ATTEMPTS ? { id: r.id, status: 'failed', error: last } : { id: r.id, status: 'retry', retryAt: s.now + retryDelayMs(r.attempts + 1), error: last });
    }
    return out;
}
