/** Vendors, tools and build words an investor update never names. */
export const FEED_DENY = [
    /\$\s?\d/, /\b\d+(\.\d+)?\s?%/, /\b(cost|costs|price|prices|pricing|salary|wage|budget|invoice amount)\b/i,
    /\b(Stripe|Helcim|Amazon|SES|Resend|Cloudflare|OVH|Quo|Supabase|Postgres|GitHub|Vercel|Expo|Capacitor|Firebase|Twilio|OpenAI|Anthropic|Claude|Fable)\b/,
    /\b(CI|e2e|schema|migration|migrations|deploy|deployed|lint|typecheck|build machine|security audit|hotfix)\b/i,
    /`/
];
const plain = (s) => s.replace(/\*\*|__/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
const cleanTitle = (t) => plain(t).replace(/^R\d+[a-z]?\s*(port)?\s*:\s*/i, '').replace(/^[a-z]/, (c) => c.toUpperCase());
/** The investor feed: newest first (dated releases first, then those not live yet), at most `limit` releases.
 *  `brands` are the names of the business's sister businesses (never shown: each portal names its own business only). */
export function investorFeed(updates, o = {}) {
    const deny = [...FEED_DENY, ...(o.brands ?? []).filter((b) => b.trim().length > 1).map((b) => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'))];
    const ok = (s) => !deny.some((r) => r.test(s));
    const rows = updates.map((u) => ({
        id: u.id, date: u.date && /^\d{4}-\d{2}-\d{2}/.test(u.date) ? u.date.slice(0, 10) : null,
        title: ok(cleanTitle(u.title)) ? cleanTitle(u.title) : `Release ${u.id.replace(/^r/i, '').toUpperCase()}`,
        points: u.points.map(plain).filter((p) => p.length > 3 && ok(p)).slice(0, o.points ?? 6)
    })).filter((r) => r.points.length > 0);
    rows.sort((a, b) => (a.date && b.date ? b.date.localeCompare(a.date) : a.date ? -1 : b.date ? 1 : b.id.localeCompare(a.id, undefined, { numeric: true })));
    return rows.slice(0, o.limit ?? rows.length);
}
