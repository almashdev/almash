/** North American numbers to E.164 (+14165550142); null when it cannot be one. Other countries must arrive with +. */
export function e164(raw, defaultCountry = '1') {
    const t = raw.trim();
    const digits = t.replace(/\D/g, '');
    if (t.startsWith('+'))
        return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
    if (defaultCountry === '1') {
        if (digits.length === 10)
            return `+1${digits}`;
        if (digits.length === 11 && digits.startsWith('1'))
            return `+${digits}`;
        return null;
    }
    return digits.length >= 7 && digits.length <= 12 ? `+${defaultCountry}${digits}` : null;
}
/** Curly quotes, long dashes, the one-sign ellipsis and odd spaces become plain: one of them makes a text go out in parts of 67 letters in place
 *  of 153, so it costs as much as a second text. Written by number: the signs themselves may not stand in this code. */
const PLAIN = [[/[\u2018\u2019\u201a]/g, "'"], [/[\u201c\u201d\u201e]/g, '"'], [/[\u2010-\u2014\u2022]/g, '-'], [/[\u00a0\u202f\u2009]/g, ' '], [/[\u200b\u2060\ufeff]/g, ''], [/\u2026/g, '...']];
export const plainSigns = (s) => PLAIN.reduce((t, [from, to]) => t.replace(from, to), s);
/** 160 characters per segment (70 with non-GSM characters); a quick estimate for the cost line in the staff UI. */
export const smsSegments = (body) => { const per = /^[\x20-\x7e\n]*$/.test(body) ? 160 : 70; return Math.max(1, Math.ceil(body.length / (body.length > per ? per - 7 : per))); };
export async function smsSend(c, to, body, fetcher = fetch) {
    const num = e164(to);
    if (!num)
        return { error: 'That phone number does not look right.', kind: 'bad_number' };
    const r = await fetcher(`${c.baseUrl ?? 'https://api.twilio.com'}/2010-04-01/Accounts/${encodeURIComponent(c.accountSid)}/Messages.json`, {
        method: 'POST',
        headers: { authorization: `Basic ${Buffer.from(`${c.accountSid}:${c.authToken}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: num, From: c.from, Body: body }).toString()
    });
    const j = (await r.json().catch(() => ({})));
    if (r.ok && j.sid)
        return { id: j.sid };
    return { error: j.message ?? `sms provider answered ${r.status}`, kind: r.status === 429 ? 'throttle' : j.code === 21211 || j.code === 21614 ? 'bad_number' : 'account' };
}
export class FakeSms {
    sent = [];
    async send(to, body) { const n = e164(to); if (!n)
        return { error: 'bad number', kind: 'bad_number' }; this.sent.push({ to: n, body }); return { id: `fake-sms-${this.sent.length}` }; }
}
