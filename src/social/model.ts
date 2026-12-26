// REQ-008 (REQ-078: built once): the social plan's words and rules for every brand's staff page and app screen. The data
// is what app.social_plan returns (sql/social-plan.sql.tmpl). No React here, so Node tests and native screens import it.
export type SocialStatus = 'draft' | 'approved' | 'rejected' | 'posted';
export type SocialDo = 'save' | 'regenerate' | 'approve' | 'reject' | 'posted' | 'approve_all';
export interface SocialPost {
  id: string; channel: string; day: string; time: string; pillar: string; format: string; caption: string; path: string | null;
  status: SocialStatus; by: string | null; posted_url: string | null;
}
export interface SocialPlan { month: string; months: string[]; counts: Partial<Record<SocialStatus, number>>; formats: Record<string, number>; rows: SocialPost[] }

export const CHANNEL_WORDS: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X', youtube: 'YouTube', threads: 'Threads', pinterest: 'Pinterest' };
export const FORMAT_WORDS: Record<string, string> = { photo: 'Photo', carousel: 'Carousel', video: 'Video' };
export const STATE_WORDS: Record<SocialStatus, string> = { draft: 'to approve', approved: 'approved', rejected: 'not used', posted: 'posted' };
export const SOCIAL_INTRO = 'Next month\'s posts are written on the plan day for each channel. Edit, write again, approve or set aside each one. Post the approved ones at their time, then paste the link here.';
export const SOCIAL_EMPTY = 'No plan for this month yet. The next plan is written on the plan day, and you get an alert and a To do when it is ready.';

export const channelName = (c: string) => CHANNEL_WORDS[c] ?? c;
export const formatName = (f: string) => FORMAT_WORDS[f] ?? f;
export const monthName = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "3 to approve · 9 approved · 0 posted · 4 photo, 4 carousel, 4 video" */
export function planSummary(p: Pick<SocialPlan, 'counts' | 'formats'>): string {
  const mix = Object.entries(p.formats).map(([k, n]) => `${n} ${formatName(k).toLowerCase()}`).join(', ');
  return `${p.counts.draft ?? 0} to approve · ${p.counts.approved ?? 0} approved · ${p.counts.posted ?? 0} posted${mix ? ` · ${mix}` : ''}`;
}

/** What staff may do to one post, in the order the page shows the buttons (the database checks each again). */
export function postActions(s: SocialStatus): SocialDo[] {
  if (s === 'draft') return ['save', 'approve', 'regenerate', 'reject'];
  if (s === 'rejected') return ['save', 'approve', 'regenerate'];
  if (s === 'approved') return ['save', 'reject', 'posted'];
  return [];
}
export const ACTION_WORDS: Record<SocialDo, string> = { save: 'Save the edit', approve: 'Approve', regenerate: 'Write it again', reject: 'Do not use', posted: 'Mark as posted', approve_all: 'Approve all drafts' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DO = new Set<SocialDo>(['save', 'regenerate', 'approve', 'reject', 'posted', 'approve_all']);
/** The server action's input from a form: { id, do, caption?, url? }, or a plain-words refusal. */
export function socialDecideInput(f: { get(k: string): unknown }): { ok: true; value: { id: string; do: SocialDo; caption?: string; url?: string } } | { ok: false; message: string } {
  const id = String(f.get('id') ?? ''); const act = String(f.get('do') ?? '') as SocialDo;
  if (!UUID.test(id)) return { ok: false, message: 'That post was not found.' };
  if (!DO.has(act)) return { ok: false, message: 'That action is not available.' };
  const value: { id: string; do: SocialDo; caption?: string; url?: string } = { id, do: act };
  if (act === 'save') {
    const caption = String(f.get('caption') ?? '').trim();
    if (caption.length < 10) return { ok: false, message: 'Write the caption (at least a sentence).' };
    value.caption = caption.slice(0, 2200);
  }
  if (act === 'posted') {
    const url = String(f.get('url') ?? '').trim();
    if (url && (!url.startsWith('https://') || url.length > 300)) return { ok: false, message: 'Paste the full post address, starting with https://.' };
    if (url) value.url = url;
  }
  return { ok: true, value };
}
