/** One word for the row: off, not connected, someone waited past the window, or fine. */
export function replyHealth(r) {
    if (!r.on)
        return 'off';
    if (!r.connected)
        return 'not_connected';
    return r.unanswered > 0 ? 'late' : 'ok';
}
export const HEALTH_WORDS = { off: 'Off', not_connected: 'Not connected', late: 'Waiting too long', ok: 'Answering' };
/** "3 min ago", "2 h ago", "4 d ago", or "never". `now` is a parameter so the words test without a clock. */
export function ago(iso, now) {
    if (!iso)
        return 'never';
    const m = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
    return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
