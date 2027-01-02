import { ApiFailure } from "./handler.js";
const bad = (m) => new ApiFailure(400, 'bad_request', m);
const words = (v, max) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);
export function parseCallSteps(body) {
    const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {});
    if (typeof b.event_id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.event_id))
        throw bad('event_id must be the id of the call.');
    if (typeof b.phone !== 'string' || !/^\+[1-9]\d{6,14}$/.test(b.phone))
        throw bad('The phone number must be in E.164 form.');
    if (typeof b.ended_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(b.ended_at) || Number.isNaN(Date.parse(b.ended_at)))
        throw bad('ended_at must be a time.');
    const steps = (Array.isArray(b.steps) ? b.steps : []).map((x) => words(x, 200)).filter((x) => x !== null).slice(0, 10);
    const summary = words(b.summary, 600);
    if (!steps.length && !summary)
        throw bad('Send the steps or the summary of the call.');
    return { event_id: b.event_id, phone: b.phone, ended_at: new Date(b.ended_at).toISOString(), summary, steps };
}
export function callStepsRoute(take) {
    return { async handle(c) {
            if (!take)
                return { data: { taken: false, why: 'phone_line_not_used' } };
            return { data: await take(parseCallSteps(c.body)) };
        } };
}
