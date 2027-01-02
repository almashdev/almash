// The visitor's side of a live chat as plain values: what an answer of the server does to the conversation, for the website's widget and
// the phone apps alike. No React here, so it runs under node --test.
import type { ChatUi } from './cards.ts';

export interface Msg { id: number; sender: 'visitor' | 'ai' | 'staff' | 'system'; body: string; staff?: string | null; ui?: ChatUi | null }
/** One answer of the chat's address (visitorAction in server.ts). */
export interface Poll { ok: boolean; error?: string; number?: string; status?: string; staff_typing?: boolean; has_contact?: boolean; agent?: string | null; token?: string; choices?: string[]; greeting?: string | null; liked?: string[]; passed?: string[]; messages?: Msg[] }
export interface VisitorState { token: string | null; msgs: Msg[]; status: string; agent: string | null; typing: boolean; hasContact: boolean; last: number; unread: number }
export const CHAT_WORDS = {
  open: 'Chat', close: 'Close', send: 'Send', save: 'Save', person: 'Talk to a person', yours: 'Your message', waiting: 'A team member will join soon.',
  closed: 'This chat is closed. Write a message to start again.', unavailable: 'Chat is not available right now. Please try again in a moment.', notSent: 'Your message did not send. Please try again.',
  contact: 'Phone or email, in case we get cut off', contactEmail: 'Your email, in case we get cut off', badContact: 'That did not look like a phone number or an email.', badEmail: 'That did not look like an email.'
} as const;

export const emptyChat = (token: string | null = null): VisitorState => ({ token, msgs: [], status: 'ai', agent: null, typing: false, hasContact: false, last: 0, unread: 0 });
export const isChatToken = (t: string | null | undefined): t is string => !!t && /^[0-9a-f]{64}$/.test(t);
/** Fold an answer in: new messages only, the unread count while the chat is closed. A chat the server no longer knows is forgotten. */
export function mergeChat(s: VisitorState, p: Poll, open: boolean): VisitorState {
  if (!p.ok) return p.error === 'not_found' ? emptyChat() : s;
  const base: VisitorState = { ...s, status: p.status ?? s.status, agent: p.agent ?? null, typing: Boolean(p.staff_typing), hasContact: p.has_contact ?? s.hasContact };
  const fresh = (p.messages ?? []).filter((m) => m.id > s.last);
  if (!fresh.length) return base;
  return { ...base, last: Math.max(...fresh.map((m) => m.id)), msgs: [...s.msgs.filter((m) => m.id > 0), ...fresh], unread: open ? 0 : s.unread + fresh.filter((m) => m.sender !== 'visitor').length };
}
/** The visitor's words show at once, under a number below zero until the server has them. */
export const withMine = (s: VisitorState, body: string): VisitorState => ({ ...s, msgs: [...s.msgs, { id: -Date.now(), sender: 'visitor', body }] });
/** Words that did not go out leave the list: they go back to the box. */
export const withoutMine = (s: VisitorState): VisitorState => ({ ...s, msgs: s.msgs.filter((m) => m.id > 0) });
export const shownMessages = (msgs: readonly Msg[]): Msg[] => msgs.filter((m) => m.sender !== 'system');
/** The contact box shows once the two have spoken and we have no way to reach the visitor. */
export const askContact = (s: VisitorState): boolean => !s.hasContact && !!s.token && s.msgs.length > 1;
export const contactBody = (v: string, emailOnly = false): { email: string } | { phone: string } => (emailOnly || v.includes('@') ? { email: v } : { phone: v });
/** Words such as "call me" hold no way to reach anyone: they are refused, so nobody waits for an answer that cannot come. */
export const isContact = (b: { email?: unknown; phone?: unknown }): boolean => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email ?? '').trim()) || String(b.phone ?? '').replace(/\D/g, '').length >= 7;
export const chatTitle = (brand: string, agent: string | null): string => (agent ? `${agent} from ${brand}` : brand);
