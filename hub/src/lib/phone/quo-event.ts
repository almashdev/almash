import { quoStatus, type QuoEvent } from '../../../../packages/kit/src/comms/quo.ts';
import { isStart, isStop, noReplyNeeded } from '../../../../packages/kit/src/comms/messages.ts';

// One verified Quo delivery as app.comms_record takes it (0018). Pure, so it is unit tested with Quo's sample payloads.
// A recording, transcript, summary or voicemail names the call (ext_id is the call's id) and carries no status, so it lands
// on the call's row without changing it. STOP and START are read from a text that came in, and whether it needs a reply (0028).
export function recordPayload(e: QuoEvent): Record<string, unknown> {
  const body = e.text ?? '';
  const keyword = e.kind === 'text' && e.direction === 'in' && e.type === 'message.received' ? (isStop(body) ? 'stop' : isStart(body) ? 'start' : null) : null;
  const no_reply = e.kind === 'text' && e.direction === 'in' ? noReplyNeeded(body) : null;
  return {
    ext_id: e.quo_id, channel: e.kind, direction: e.direction, number: e.their_number, at: e.at, answered_at: e.answered_at, ended_at: e.completed_at,
    status: quoStatus(e), text_length: e.text === null ? null : e.text.length, body: e.text, media: e.media, error_code: e.error_code, duration: e.duration,
    recordings: e.recordings, transcript: e.transcript, summary: e.summary, next_steps: e.next_steps, voicemail_text: e.voicemail_text, voicemail_url: e.voicemail_url, keyword, no_reply
  };
}

/** The shared line's number a delivery belongs to: the one it names; a number that is not ours is not ours to record
 *  (null: acknowledged and ignored). Only a delivery that names no number falls back to the first line. */
export function lineFor(e: Pick<QuoEvent, 'line_number'>, lines: readonly string[]): string | null {
  if (e.line_number) return lines.includes(e.line_number) ? e.line_number : null;
  return lines[0] ?? null;
}

/** A database refusal that a retry cannot fix (SQLSTATE class 22: bad data; 23514: a check): logged and acknowledged. */
export const permanentDbError = (code: string | undefined): boolean => !!code && (code.startsWith('22') || code === '23514');

/** The hub's own milestone text to the owner (0050, REQ-144): not a customer conversation, so it is never filed in the
 *  phone inbox (where it would count as a staff reply and show the totals to everyone on the line). */
export const isMilestoneText = (p: Record<string, unknown>): boolean =>
  p.channel === 'text' && p.direction === 'out' && typeof p.body === 'string' && /^Milestone\. [^:]+: \d+ (visitors at once|requests in a day)/.test(p.body);
