import { quoStatus, type QuoEvent } from '../../../../packages/kit/src/comms/quo.ts';
import { isStart, isStop } from '../../../../packages/kit/src/comms/messages.ts';

// One verified Quo delivery as app.comms_record takes it (0018). Pure, so it is unit tested with Quo's sample payloads.
// A recording, transcript, summary or voicemail names the call (ext_id is the call's id) and carries no status, so it lands
// on the call's row without changing it. STOP and START are read from a text that came in.
export function recordPayload(e: QuoEvent): Record<string, unknown> {
  const body = e.text ?? '';
  const keyword = e.kind === 'text' && e.direction === 'in' && e.type === 'message.received' ? (isStop(body) ? 'stop' : isStart(body) ? 'start' : null) : null;
  return {
    ext_id: e.quo_id, channel: e.kind, direction: e.direction, number: e.their_number, at: e.at, answered_at: e.answered_at, ended_at: e.completed_at,
    status: quoStatus(e), text_length: e.text === null ? null : e.text.length, body: e.text, media: e.media, error_code: e.error_code, duration: e.duration,
    recordings: e.recordings, transcript: e.transcript, summary: e.summary, next_steps: e.next_steps, voicemail_text: e.voicemail_text, voicemail_url: e.voicemail_url, keyword
  };
}

/** The shared line's number a delivery belongs to: the one it names when that is a line, else the first line. */
export function lineFor(e: Pick<QuoEvent, 'line_number'>, lines: readonly string[]): string | null {
  return e.line_number && lines.includes(e.line_number) ? e.line_number : lines[0] ?? null;
}
