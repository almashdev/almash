// Pictures of a bug report through the brand's upload queue (uploads/core.ts): each goes out in the background the moment it is
// picked, and the report follows once they are there, also when the person has long gone on. A brand registers bugShotSender
// (or the app's appSender) and bugReportFinisher under the two names below; without them, or on a page that does not know who
// is signed in, the form sends the pictures with the report as before. No browser code here.
import { Refused, type Finisher, type Outbox, type Result } from '../uploads/core.ts';

export const BUG_SHOT = 'bug-shot';
export const BUG_REPORT = 'bug-report';
/** The queue to use, or null: today's way. */
export const bugQueue = <T extends Outbox>(box: T | null | undefined): T | null => (box && box.user !== null && box.handles(BUG_SHOT, BUG_REPORT) ? box : null);
/** A report's pictures in the queue; `id` is also what the server makes the report's own id from. */
export const bugGroup = (id: string): string => `bug:${id}`;
/** What pressing Send does with the group's pictures: 'now' (all there), 'later' (some on their way), 'stuck' (one was refused). */
export function bugSend(box: Outbox, group: string): 'now' | 'later' | 'stuck' {
  return box.group(group).some((j) => j.state === 'refused') ? 'stuck' : box.unsent(group) ? 'later' : 'now';
}
export type BugArgs = Record<string, unknown> & { group: string };
/** The report as the server reads it: the form's fields and the pictures it stored already. */
export const bugBody = (args: BugArgs, shots: Result[]): Record<string, unknown> => ({ ...args, stored: shots.map((r) => r.shot).filter(Boolean) });
/** POSTs the report to the brand's route. Throws Refused in the server's words; any other error is worth another try. */
export async function postBugReport(endpoint: string, args: BugArgs, shots: Result[]): Promise<string | null> {
  const fd = new FormData();
  fd.set('report', JSON.stringify(bugBody(args, shots)));
  const res = await fetch(endpoint, { method: 'POST', body: fd });
  if (res.status === 429 || res.status >= 500) throw new Error('busy');
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; data?: { number?: string } };
  if (!res.ok || !j.ok) throw new Refused(j.message ?? 'The report was not sent. Try again.');
  return j.data?.number ?? null;
}
/** The save that waits for the pictures, for the queue's `finishers`. */
export const bugReportFinisher = (endpoint = '/api/bug-report'): Finisher => async (args, shots) => { await postBugReport(endpoint, args as BugArgs, shots); };
