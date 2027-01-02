// Letters to the press and to businesses, the server's side (REQ-162). The minute tick calls runOutreach AFTER the email sender, so
// that nothing here holds up an email to a customer: it draws and queues the letters the database chose, then reads the pages that wait for a
// check, all within one short limit. The sender asks the database again for each letter (runOutbox, mayLeave). The page calls outreachAction.
import { guardedFetch } from "../supply/guarded-fetch.js";
import { readContactPage } from "./check.js";
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const color = (c, d) => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : d);
const links = (t) => esc(t).replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#1d4ed8">${u}</a>`).replace(/\n/g, '<br>');
/** One letter as an email: plain, in the brand's colour, and below it what the law asks for: who we are, where, why, and how to stop it. */
export function outreachEmail(look, b, l, unsubscribeUrl) {
    const accent = color(look.accent, '#111827'), on = color(look.accentText, '#ffffff'), address = b.address.replace(/\s+/g, ' ').trim(), legal = b.legal_name && b.legal_name !== b.name ? `${b.name}, ${b.legal_name}` : b.name;
    const head = look.logoUrl && /^https:\/\//.test(look.logoUrl) ? `<img src="${esc(look.logoUrl)}" alt="${esc(b.name)}" height="32" style="display:block;height:32px;border:0">` : `<span style="font:700 20px/1.2 Arial,sans-serif;color:${on}">${esc(b.name)}</span>`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(l.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:${accent};padding:18px 24px">${head}</td></tr>
<tr><td style="padding:24px;font:16px/1.55 Arial,sans-serif;color:#111827;word-break:break-word">
${l.body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${links(p)}</p>`).join('\n')}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font:13px/1.5 Arial,sans-serif;color:#52525b">${l.notice ? `${esc(l.notice)}.<br>` : ''}You are receiving this because ${esc(l.reason)}.<br>${esc(legal)}<br>${esc(address)}<br>${links(b.site)}<br>${esc(b.reach)}<br><a href="${esc(unsubscribeUrl)}" style="color:#52525b">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
    return { html, text: `${l.body.trim()}\n\n--\n${l.notice ? `${l.notice}.\n` : ''}You are receiving this because ${l.reason}.\n${legal}\n${address}\n${b.site}\n${b.reach}\nUnsubscribe: ${unsubscribeUrl}\n` };
}
const said = (e) => (e instanceof Error ? e.message.slice(0, 200) : 'failed');
/** What takes longer than `ms` counts as not read. */
const within = (p, ms) => new Promise((ok) => { const t = setTimeout(() => ok(null), ms); p.then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(null); }); });
/** At most this many pages in one run, and no new one with less than this left. */
const PAGES = 3, LEAST_MS = 2000;
/** One tick, after the email sender. One page or letter that fails never holds up the others. */
export async function runOutreach(d) {
    const get = d.fetchPage ?? guardedFetch;
    let failed = 0, queued = 0, checked = 0;
    const r = (await d.db.run());
    for (const l of r?.letters ?? []) {
        try {
            const url = await d.unsubscribeUrl(l.to);
            if (await d.db.queue({ id: l.id, unsubscribe_url: url, ...outreachEmail(d.look, r.brand, l, url) }))
                queued++;
        }
        catch (e) {
            failed++;
            console.error(`outreach letter: ${said(e)}`);
        }
    }
    const until = Date.now() + (d.pagesMs ?? 20_000);
    for (let n = 0; n < PAGES && until - Date.now() > Math.min(LEAST_MS, (d.pagesMs ?? 20_000) / 2); n++) {
        const c = ((await d.db.due(1)) ?? [])[0]; // one at a time: taking one counts as a try
        if (!c)
            break;
        checked++;
        try {
            // the address comes from an agent that reads the open web: guardedFetch reaches public web servers only, checked at each redirect
            const left = until - Date.now(), page = await within(get(c.url, { userAgent: d.userAgent, timeoutMs: Math.min(8000, left), maxBytes: 2_000_000, maxHops: 3 }), left);
            const ok = page !== null && page.status === 200 && page.body !== '' && /html|text\/plain/i.test(page.type);
            await d.db.checked({ id: c.id, read: ok, ...(ok ? { url: page.url, ...readContactPage(page.body, c) } : {}) });
        }
        catch (e) {
            failed++;
            console.error(`outreach page check: ${said(e)}`);
        }
    }
    return { checked, queued, failed };
}
const pick = (b, keys) => Object.fromEntries(keys.filter((k) => b[k] !== undefined && b[k] !== null).map((k) => [k, b[k]]));
/** One request of the page: action read, record or settings. The database decides who may do it. */
export async function outreachAction(d, body) {
    const action = String(body.action ?? '');
    try {
        if (action === 'read')
            return { ok: true, data: await d.read() };
        if (action === 'record')
            return { ok: true, data: await d.save(pick(body, ['id', 'outcome', 'published_url', 'note'])) };
        if (action === 'settings')
            return { ok: true, data: await d.settings(pick(body, ['kind', 'seen', 'enabled', 'daily_max', 'subject', 'letter', 'follow_up', 'facts', 'story', 'title', 'pitch', 'article', 'good_until', 'is_active', 'settings'])) };
    }
    catch (e) {
        const words = d.refusal ? d.refusal(e) : e instanceof Error && /^(P0001|P0002|42501|22023)$/.test(String(e.code)) ? e.message : null;
        if (!words)
            console.error(`outreach ${action}: ${said(e)}`);
        return { ok: false, error: words ?? 'That did not work. Try again.' };
    }
    return { ok: false, error: 'action' };
}
