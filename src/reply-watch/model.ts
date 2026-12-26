// REQ-108 (CarmaCars REQ-1173): the Reply channels matrix row, as app.reply_channel_matrix returns it, and its plain words.
export interface ReplyChannelRow {
  channel: string; label: string; on: boolean; connected: boolean; missing: string | null; window_minutes: number;
  last_in: string | null; last_reply: string | null; code_7d: number; assistant_7d: number; person_7d: number; unanswered: number;
}
export type ReplyHealth = 'off' | 'not_connected' | 'late' | 'ok';

/** One word for the row: off, not connected, someone waited past the window, or fine. */
export function replyHealth(r: ReplyChannelRow): ReplyHealth {
  if (!r.on) return 'off';
  if (!r.connected) return 'not_connected';
  return r.unanswered > 0 ? 'late' : 'ok';
}
export const HEALTH_WORDS: Record<ReplyHealth, string> = { off: 'Off', not_connected: 'Not connected', late: 'Waiting too long', ok: 'Answering' };

/** "3 min ago", "2 h ago", "4 d ago", or "never". `now` is a parameter so the words test without a clock. */
export function ago(iso: string | null, now: Date): string {
  if (!iso) return 'never';
  const m = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
