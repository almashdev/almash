// One inbox for staff (REQ-150): the shapes sql/inbox.sql.tmpl answers with and the small rules of the screens. Pure.
import { dayClockTo } from '../time/clock.ts';
import { waitWords } from '../ui/wait-words.ts';

export type Channel = 'chat' | 'email' | 'text' | 'form' | 'call';
export interface InboxRow {
  /** the key of the thread: a customer, or a conversation. Never an address */ c: string;
  name: string | null; channels: Channel[]; words: string; ours: boolean; at: string | null; waits: boolean; since: string | null; unread: boolean;
  linked: boolean; /** the first name of who has it */ with: string | null; /** whom it may belong to */ guess?: string | null;
}
export interface InboxList { rows: InboxRow[]; more: boolean; counts: { waiting: number; mine: number; link: number } }
export interface InboxLine { conv: string; at: string; channel: Channel; sent: boolean; who?: string; subject?: string; body?: string; note?: boolean; state?: string }
export interface InboxWay { channel: Channel; id: string; to: string | null }
export interface InboxCard { label: string; email?: string | null; phone?: string | null; url?: string | null; records?: Array<{ label: string; status?: string | null; url?: string | null }> }
export interface InboxPart { conv: string; channel: Channel; at: string | null; /** person: staff linked it; sure: it joined by itself */ link: 'person' | 'sure' | null }
export interface InboxThread extends Omit<InboxRow, 'guess'> {
  person: string | null; card: InboxCard | null; email: string | null; phone: string | null; lead: string | null; mine: boolean; can_link: boolean;
  /** may take it or give it back; may say it needs no answer: who may answer it */ can_take: boolean; can_done: boolean;
  ways: InboxWay[]; guess: { key: string; label: string | null } | null; parts: InboxPart[]; lines: InboxLine[]; more: boolean;
}
export interface HistoryRow { at: string; kind: 'message' | 'site' | 'update' | 'work'; channel?: Channel; sent?: boolean; who?: string; title?: string; detail?: string; url?: string; note?: boolean; state?: string }

export const CHANNEL_WORD: Record<Channel, string> = { chat: 'Chat', email: 'Email', text: 'Text', form: 'Form', call: 'Call' };
export const INBOX_TABS = [['waiting', 'Waiting'], ['mine', 'Mine'], ['link', 'To link'], ['all', 'All'], ['aside', 'Set aside']] as const;
export type InboxTab = (typeof INBOX_TABS)[number][0];
export const INBOX_EMPTY: Record<InboxTab, string> = { waiting: 'Everyone has an answer.', mine: 'Nothing is yours right now.', link: 'Nothing to link.', all: 'No conversations yet.', aside: 'Nothing was set aside.' };
export const HISTORY_KINDS = [['', 'All'], ['message', 'Messages'], ['work', 'Work'], ['update', 'Updates'], ['site', 'Site visits']] as const;

/** "5 min", "3 h", "2 days": how long somebody waits. */
export const waitFor = (since: string | null, now = Date.now()): string => (since ? waitWords(Math.max(0, Math.floor((now - Date.parse(since)) / 60_000))) : '');
/** The words of an update: the business's own for its code, else the code in plain words. */
export const updateTitle = (code: string | undefined, titles?: Readonly<Record<string, string>>): string => {
  const w = (code && titles?.[code]) || (code || 'Update').replace(/_/g, ' ');
  return w[0]!.toUpperCase() + w.slice(1);
};
export const at = (t: string | null | undefined): string => (t ? dayClockTo(t) : '');

/** The way to answer first: the way their newest message came in, when it can be answered that way. */
export function wayFirst(t: Pick<InboxThread, 'ways' | 'lines'>): InboxWay | null {
  for (let i = t.lines.length - 1; i >= 0; i--) {
    const l = t.lines[i]!;
    if (l.sent || l.note) continue;
    const by = l.channel === 'form' ? 'email' : l.channel === 'call' ? 'text' : l.channel, w = t.ways.find((x) => x.channel === by);
    return w ?? t.ways[0] ?? null;
  }
  return t.ways[0] ?? null;
}
/** The way the answer goes: what was there when they started to write (`held`), so a message that comes in meanwhile never changes the address
 *  under it. With nothing written, the way they picked, or the first. */
export const wayNow = (ways: readonly InboxWay[], by: Channel | undefined, held: InboxWay | null): InboxWay | undefined => held ?? ways.find((w) => w.channel === by) ?? ways[0];
/** The newest message on the screen: "No answer needed" is about that one and the ones before it, never about one nobody saw. */
export const newestShown = (lines: readonly InboxLine[]): string | undefined => lines[lines.length - 1]?.at;
/** The subject of an answer: theirs with one "Re:", or the words the business starts with. */
export function answerSubject(lines: readonly InboxLine[], start = ''): string {
  for (let i = lines.length - 1; i >= 0; i--) {
    const s = lines[i]!.subject?.trim();
    if (lines[i]!.channel === 'email' && s) return `Re: ${s.replace(/^(\s*(re|aw|fwd?|tr)\s*:)+\s*/i, '')}`.slice(0, 200);
  }
  return start;
}
/** The conversation named in the page address (?c=), when it looks like one. */
export function inboxInAddress(search: string): string | null {
  const c = new URLSearchParams(search).get('c') ?? '';
  return /^[\w:-]{1,120}$/.test(c) ? c : null;
}

/** A message that is still on its way is no problem: only one that did not arrive is red. */
export const goesOut = (state: string): true | undefined => state === 'On its way' || undefined;
