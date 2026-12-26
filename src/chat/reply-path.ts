// Live chat: what happens when the assistant does not reply (from CarmaCars reply-path.ts). Words for the visitor's
// hand-over and a note for staff. Pure.
import type { AgentResult } from './agent.ts';

export const QUOTA_REASON = 'the assistant is off for today (daily AI allowance reached)';

export const failureNote = (msg: string) => `The assistant could not reply (${msg.replace(/\s+/g, ' ').slice(0, 200)}). Live chat shows "AI replies paused" until a reply works again. Please answer the visitor.`;
export const pausedNote = (reason: string) => `AI replies paused: ${reason}. Please answer the visitor.`;

/** Where a staff answer goes, shown at the reply box (website and app). `ok: false` means nobody reads it unless they come back. */
export function replyReach(t: { visitor_online?: boolean | null; email?: string | null; phone?: string | null; email_stopped?: boolean | null }): { ok: boolean; text: string } {
  if (t.visitor_online) return { ok: true, text: 'They are on the site now and read this in the chat.' };
  if (t.email && !t.email_stopped) return { ok: true, text: `They left. Your answer goes to ${t.email}.` };
  const why = t.email ? `Emails to ${t.email} come back.` : 'They left no email.';
  return { ok: false, text: t.phone ? `${why} Call or text ${t.phone}: they read this only if they come back to the chat.` : `${why} They read this only if they come back to the chat.` };
}

/** What the visitor pressed on the cards, in one line for a staff screen of the app; '' when nothing. */
export function tasteLine(tastes: ReadonlyArray<{ name: string; liked: boolean }> | null | undefined): string {
  const of = (liked: boolean) => (tastes ?? []).filter((x) => x.liked === liked).map((x) => x.name).join(', ');
  return [of(true) && `Likes: ${of(true)}.`, of(false) && `Not for them: ${of(false)}.`].filter(Boolean).join(' ');
}

/** The hand-over for a result without a reply: the reason staff see, whether it is the day's allowance, a note when it failed, and the instant reply (`hold`) for an escalation topic the brand answers. */
export function handoffFor(r: Pick<AgentResult, 'ok' | 'error' | 'handoff'>): { reason: string; quota: boolean; note: string | null; hold?: string } {
  if (r.error?.startsWith('quota')) return { reason: QUOTA_REASON, quota: true, note: pausedNote('today\'s AI allowance for live chat is used') };
  if (!r.ok) return { reason: r.handoff?.reason ?? 'the assistant is not available', quota: false, note: failureNote(r.error ?? 'no answer from the model') };
  return { reason: r.handoff?.reason ?? 'the assistant handed over', quota: false, note: null, ...(r.handoff?.hold ? { hold: r.handoff.hold } : {}) };
}
