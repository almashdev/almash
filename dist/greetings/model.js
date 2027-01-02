const day = (iso) => new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const dollars = (c) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;
/** What one email says, in plain text: the business's own template escapes it and adds its look, address and unsubscribe link. */
export function greetingWords(r) {
    const o = r.solemn ? {} : r.offer;
    return {
        subject: r.greeting,
        hello: `Hi ${r.name?.trim() || 'there'},`,
        message: r.message.charAt(0).toUpperCase() + r.message.slice(1),
        code: o.code && o.bps && o.max_cents && o.ends_on ? { code: o.code, saves: `${o.bps / 100}% off, up to ${dollars(o.max_cents)}`, until: day(o.ends_on) } : null,
        points: !r.solemn && r.points > 0 ? `${r.points.toLocaleString('en-CA')} points` : null
    };
}
/** The minute job. A row whose email could not be queued stays waiting and is tried on the next minute. */
export async function runGreetings(d, limit = 25) {
    await d.open();
    let queued = 0, failed = 0, first;
    for (const r of await d.next(limit)) {
        try {
            if (await d.queue(r, greetingWords(r)))
                queued++;
        }
        catch (e) {
            failed++;
            first ??= e;
        }
    }
    if (failed && !queued)
        throw new Error(`No greeting could be queued (${failed}): ${first instanceof Error ? first.message : String(first)}`);
    return { queued, failed };
}
/** An Admin's form as app.greeting_save takes it. The server action checks the Admin, then calls it with this. */
export function greetingForm(f) {
    const s = (k) => String(f.get(k) ?? '').trim();
    const code = s('code');
    if (code)
        return { code, enabled: f.get('enabled') === 'on', greeting: s('greeting'), message: s('message'), next_on: s('next_on') };
    const num = (k, scale = 1) => {
        const n = Math.round(Number(s(k)) * scale);
        if (s(k) === '' || !Number.isFinite(n) || n < 0)
            throw new Error('Fill in each number');
        return n;
    };
    const out = { enabled: f.get('enabled') === 'on' };
    if (f.has('discount')) {
        out.discount_bps = num('discount', 100);
        out.max_discount_cents = num('most', 100);
        out.valid_days = num('days');
    }
    if (f.has('points'))
        out.points = num('points');
    return out;
}
export const greetingDay = day;
