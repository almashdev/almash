import { ApiFailure } from "../internal/handler.js";
import { signRequest } from "../internal/sign.js";
// A message to one of our own people (hub 0068, REQ-162). The business names the person by their hub staff id and never holds or sends a number:
// the hub checks that they work for this business, tries WhatsApp, and sends a text when WhatsApp does not deliver. A question of an agent has
// numbered answers there; the number that comes back is posted to this business: POST /internal/v1/comms/answer (staffAnswerRoute).
export const HUB_STAFF_PATH = '/internal/v1/comms/staff';
async function post(c, body, key, fetcher) {
    const raw = JSON.stringify(body);
    const r = await fetcher(c.base.replace(/\/$/, '') + HUB_STAFF_PATH, { method: 'POST', body: raw, cache: 'no-store', signal: AbortSignal.timeout(20_000),
        headers: { 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}), ...signRequest({ keyId: c.keyId, secret: c.secret, method: 'POST', pathAndQuery: HUB_STAFF_PATH, body: raw }) } });
    return { status: r.status, j: await r.json().catch(() => null) };
}
/** One message, once per id however often it is asked. final: asking again changes nothing. */
export async function sendStaffMessage(c, m, fetcher = fetch) {
    try {
        const { status, j } = await post(c, { staff_id: m.staff_id, body: m.body, urgent: m.urgent, ask: m.ask ?? null }, `reach-${m.id}`, fetcher);
        if (status === 200 && j?.data)
            return { ok: true, channel: j.data.channel === 'whatsapp' ? 'whatsapp' : 'text' };
        return { ok: false, error: (j?.error?.message ?? `The hub answered ${status}.`).slice(0, 300), final: status === 403 || status === 409 || status === 422 };
    }
    catch {
        return { ok: false, error: 'The hub did not answer.', final: false };
    }
}
export async function staffMessageFates(c, ids, fetcher = fetch) {
    const r = await post(c, { results: ids.map((id) => `reach-${id}`) }, null, fetcher).catch(() => null), rows = r?.status === 200 ? r.j?.data?.results : null;
    if (!Array.isArray(rows))
        return null;
    return rows.map(({ key, state, channel, error }) => ({ id: String(key).replace(/^reach-/, ''), state, channel, error }));
}
/** They opened it after the WhatsApp went: no text follows. */
export async function callOffStaffMessages(c, ids, fetcher = fetch) {
    if (ids.length)
        await post(c, { called_off: ids.map((id) => `reach-${id}`) }, null, fetcher).catch(() => undefined);
}
/** In the business's internal handler: 'POST /comms/answer': staffAnswerRoute((a) => rpc(...)). save checks that this person may answer this
 *  question, records it and gives the sentence that goes back on WhatsApp ("Maya has your answer: Yes", or who answered before). */
export function staffAnswerRoute(save) {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    return { async handle(c) {
            const b = (c.body ?? {});
            const option = Number.isInteger(b.option) && b.option >= 0 && b.option < 8 ? b.option : null;
            const words = typeof b.words === 'string' && b.words.trim() ? b.words.trim().slice(0, 1000) : null;
            if (typeof b.question_id !== 'string' || !UUID.test(b.question_id) || typeof b.staff_id !== 'string' || !UUID.test(b.staff_id) || (option === null) === (words === null)) {
                throw new ApiFailure(400, 'bad_request', 'The answer is not complete.');
            }
            return { data: { reply: await save({ question_id: b.question_id, staff_id: b.staff_id, option, words }) } };
        } };
}
