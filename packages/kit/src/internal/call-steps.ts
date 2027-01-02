import { ApiFailure, type Route } from './handler.ts';

// POST /internal/v1/calls/steps (optional): what a person of ours agreed in a call on the shared line, for this business's agent.
// The hub sends it when this business alone knows the caller. Only the next steps and a short summary come, never the transcript or
// the recording, and anything else in the body is dropped. The answer (schemas.ts CALL_STEPS): taken, or why not.
//   'POST /calls/steps': callStepsRoute((steps) => call('_agent_call_steps', steps)),      sql/agents-calls.sql.tmpl
//   'POST /calls/steps': callStepsRoute(null),                                             a business with no phone line: nothing is stored
export interface CallSteps { event_id: string; phone: string; ended_at: string; summary: string | null; steps: string[] }

const bad = (m: string) => new ApiFailure(400, 'bad_request', m);
const words = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : null);

export function parseCallSteps(body: unknown): CallSteps {
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  if (typeof b.event_id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(b.event_id)) throw bad('event_id must be the id of the call.');
  if (typeof b.phone !== 'string' || !/^\+[1-9]\d{6,14}$/.test(b.phone)) throw bad('The phone number must be in E.164 form.');
  if (typeof b.ended_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(b.ended_at) || Number.isNaN(Date.parse(b.ended_at))) throw bad('ended_at must be a time.');
  const steps = (Array.isArray(b.steps) ? b.steps : []).map((x) => words(x, 200)).filter((x): x is string => x !== null).slice(0, 10);
  const summary = words(b.summary, 600);
  if (!steps.length && !summary) throw bad('Send the steps or the summary of the call.');
  return { event_id: b.event_id, phone: b.phone, ended_at: new Date(b.ended_at).toISOString(), summary, steps };
}

export function callStepsRoute(take: ((steps: CallSteps) => Promise<unknown>) | null): Route {
  return { async handle(c) {
    if (!take) return { data: { taken: false, why: 'phone_line_not_used' } };
    return { data: await take(parseCallSteps(c.body)) };
  } };
}
