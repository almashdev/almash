import { normaliseEmail, normalisePhone } from "../track/leads.js";
const name = (v) => { const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''; return s.length >= 2 && s.length <= 80 && !/@|https?:/i.test(s) ? s : undefined; };
/** A phone number a person could have: 8 to 15 digits, not one digit over and over. */
export function phoneOf(v) { const p = normalisePhone(v); return p && !/^\+?1?(\d)\1+$/.test(p) ? p : undefined; }
/** Only what is complete and valid, so a half typed address is never kept. */
export function cleanContact(raw) {
    const n = name(raw.name), e = normaliseEmail(raw.email) ?? undefined, p = phoneOf(raw.phone);
    return { ...(n ? { name: n } : {}), ...(e ? { email: e } : {}), ...(p ? { phone: p } : {}) };
}
export const reachable = (c) => !!(c.email || c.phone);
export const FIELDS = { name: 'name', email: 'email', phone: 'phone' };
export function contactFrom(get, f = FIELDS) {
    const names = Array.isArray(f.name) ? f.name.map((k) => String(get(k) ?? '').trim()).filter(Boolean).join(' ') : f.name ? get(f.name) : '';
    return cleanContact({ name: names, email: f.email ? get(f.email) : '', phone: f.phone ? get(f.phone) : '' });
}
export const formName = (v) => (typeof v === 'string' && /^[a-z][a-z0-9_]{1,39}$/.test(v) ? v : null);
/** The random mark of one browser or one phone. It says nothing about the person. */
export const browserMark = (v) => (typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) ? v : null);
export const GATE_OFF = { photos: false, dates: false, free: 4, skip: true };
export const GATE_DAYS = 90;
/** Does photo `index` (from 0) of `total` ask for the number? Never on an item with only the free photos. */
export function photoLocked(index, total, r) {
    const free = Math.max(1, Math.floor(r.free));
    return r.photos && total > free && index >= free;
}
/** "(416) 555-0134" as it is typed. A number that starts with + stays as the person writes it. */
export function formatPhone(input) {
    if (input.trim().startsWith('+'))
        return input.replace(/[^\d+ ]/g, '').slice(0, 20);
    let d = input.replace(/\D/g, '');
    if (d.length > 10 && d.startsWith('1'))
        d = d.slice(1);
    d = d.slice(0, 10);
    return !d ? '' : d.length < 4 ? `(${d}` : d.length < 7 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
/** The words of the box. The brand changes any of them; `offers` names the brand, because consent belongs to one business. */
export const gateWords = (brand, w = {}) => ({
    title: 'What is your number?', why: { photos: 'Then you see every photo.', dates: 'Then you see every open day.' }, label: 'Mobile number',
    use: 'We call or text only about what you look at here.', offers: `Also text me offers from ${brand}. Reply STOP to end them.`,
    send: 'Continue', skip: 'Skip for now', signIn: 'Have an account? Sign in', close: 'Close', bad: 'Enter your number with the area code.', failed: 'That did not work. Try again, or skip it.', thanks: 'Thank you.', ...w
});
// ---------------------------------------------------------------- following up
export const HOWS = [['call', 'Call'], ['text', 'Text'], ['email', 'Email'], ['visit', 'In person']];
export const RESULTS = [['reached', 'We talked'], ['no_answer', 'No answer'], ['left_message', 'Left a message'], ['later', 'Asked us to come back later'], ['won', 'Won'], ['lost', 'Lost']];
export const LOST = [['price', 'Too dear'], ['dates', 'Not available on their dates'], ['elsewhere', 'Went somewhere else'], ['no_need', 'No longer needs it'], ['no_reply', 'Never answered'], ['wrong_contact', 'Wrong number or address'], ['other', 'Something else']];
export const AGAIN = [['', 'No reminder'], ['60', 'In 1 hour'], ['240', 'In 4 hours'], ['1440', 'Tomorrow'], ['4320', 'In 3 days'], ['10080', 'In a week']];
/** A call in one tap: what came of it, and when the next To do opens. */
export const CALL_TAPS = [
    { key: 'reached', label: 'We talked', next: 'No reminder', result: 'reached', again: '', lost_why: '' },
    { key: 'no_answer', label: 'No answer', next: 'Again in 4 hours', result: 'no_answer', again: '240', lost_why: '' },
    { key: 'left_message', label: 'Left a message', next: 'Again tomorrow', result: 'left_message', again: '1440', lost_why: '' },
    { key: 'later', label: 'Call back later', next: 'Again in 3 days', result: 'later', again: '4320', lost_why: '' },
    { key: 'no_need', label: 'Not interested', next: 'Closes the lead', result: 'lost', again: '', lost_why: 'no_need' }
];
/** The tap as app.lead_outcome takes it, or null when it is none of ours. */
export function callTap(fd) {
    const t = CALL_TAPS.find((x) => x.key === fd.get('tap')), id = String(fd.get('id') ?? '');
    return t && /^[0-9a-f-]{36}$/i.test(id) ? { id, how: 'call', result: t.result, again: t.again, lost_why: t.lost_why, note: String(fd.get('note') ?? '').trim().slice(0, 1500) } : null;
}
const word = (list, k) => list.find(([x]) => x === k)?.[1] ?? '';
export const lostWord = (k) => word(LOST, k);
/** Where a lead came from, in words. `forms` are the brand's own names of its forms. */
export function sourceWords(l, forms = {}) {
    const plain = (s) => { const t = s.replace(/[_-]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
    const form = forms[l.form] ?? `${plain(l.form)} form`;
    if (l.source === 'unfinished_form')
        return `${form}, not sent`;
    if (l.source === 'phone_box')
        return l.form === 'dates_box' ? 'Phone box on the calendar' : 'Phone box on the photos';
    if (l.source === 'missed_call')
        return 'Missed call';
    return l.source === l.form || ['website', 'site', 'game'].includes(l.source) ? form : `${form}, ${plain(l.source)}`;
}
const left = (iso, now) => { const m = Math.max(1, Math.round((Date.parse(iso) - now) / 60_000)); return m < 90 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440)} days`; };
/** Who has the lead, and how long a claim that nobody used yet still lasts. */
export const heldLine = (l, now = Date.now()) => (!l.owner ? 'Free to take' : l.claim_until && Date.parse(l.claim_until) > now ? `${l.owner}, ${left(l.claim_until, now)} left to make contact` : l.owner);
export const nextLine = (l, now = Date.now()) => (!l.follow_up_at || ['won', 'lost', 'spam', 'merged'].includes(l.status ?? '') ? null : Date.parse(l.follow_up_at) <= now ? 'Contact them now' : `Contact them in ${left(l.follow_up_at, now)}`);
/** The totals of the box over the days read, for the staff page. */
export const gateTotals = (rows) => rows.reduce((t, r) => ({ shown: t.shown + r.shown, given: t.given + r.given, skipped: t.skipped + r.skipped, closed: t.closed + r.closed }), { shown: 0, given: 0, skipped: 0, closed: 0 });
