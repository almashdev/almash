import { readCapped } from "../lens/server.js";
import { isBot, pageField } from "../track/shared.js";
import { browserMark, cleanContact, formName, phoneOf } from "./model.js";
const no = (status = 204) => ({ status, body: {} });
const about = (v, keep) => { if (typeof v === 'string' && v.length <= 200 && keep?.test(v))
    return v; const p = typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? pageField(v, 200) : null; return p ?? null; };
/** One write, from the website's route or from the phone app's own API. */
export async function leadOp(d, b) {
    const browser = browserMark(b.mark);
    if (!browser || (await d.staff?.()))
        return no();
    const base = async () => ({ browser, visitor: await d.visitor(), account_id: await d.account() });
    if (b.op === 'typed') {
        const form = formName(b.form);
        if (!form || !Object.hasOwn(d.forms, form) || !(await d.limit('lead-typed', 30, '1 hour')))
            return no();
        await d.rpc('lead_typed', { ...(await base()), form, about: about(b.about, d.publicPage) ?? about(b.page, d.publicPage), finish: d.forms[form].finish, ...cleanContact(b) });
        return no();
    }
    if (b.op === 'sent') {
        const form = formName(b.form);
        if (form && Object.hasOwn(d.forms, form) && (await d.limit('lead-sent', 60, '1 hour')))
            await d.rpc('lead_form_done', { browser, form });
        return no();
    }
    if (b.op === 'forget') {
        if (await d.limit('lead-sent', 60, '1 hour'))
            await d.rpc('lead_forget', { browser });
        return no();
    }
    if (b.op === 'look') {
        // somebody stayed on one item (kit supplier-leads): a lead only when the database already knows how to reach them
        const page = about(b.about, d.publicPage) ?? about(b.page, d.publicPage);
        if (!page || !(await d.limit('lead-look', 30, '1 hour')))
            return no();
        const r = await d.rpc('lead_look', { ...(await base()), about: page });
        if (r?.new && r.id)
            await d.onLead?.(r.id, 'long_look');
        return no();
    }
    const kind = b.kind === 'photos' || b.kind === 'dates' ? b.kind : null;
    if (!kind)
        return no(400);
    if (b.op === 'count') {
        if (['shown', 'skipped', 'closed'].includes(String(b.e)) && (await d.limit('lead-box', 60, '1 hour')))
            await d.rpc('lead_box_count', { kind, e: b.e });
        return no();
    }
    if (b.op !== 'phone')
        return no(400);
    const phone = phoneOf(b.phone);
    if (!phone)
        return { status: 400, body: { ok: false, message: 'Enter your number with the area code.' } };
    if (!(await d.limit('lead-phone', 10, '1 hour')))
        return { status: 429, body: { ok: false, message: 'That is a lot of tries. Wait a while, or skip it.' } };
    const r = await d.rpc('lead_phone', { ...(await base()), kind, phone, offers: b.offers === true, about: about(b.about, d.publicPage) ?? about(b.page, d.publicPage) });
    if (r?.new && r.id)
        await d.onLead?.(r.id, kind === 'dates' ? 'dates_box' : 'photo_box');
    return { status: 200, body: { ok: true } };
}
/** Sent by a page of this site: a browser says so in Sec-Fetch-Site, an older one in Origin. */
function ownPage(h) {
    const site = h.get('sec-fetch-site');
    if (site)
        return site.toLowerCase() === 'same-origin';
    try {
        return new URL(h.get('origin') ?? '').host.toLowerCase() === (h.get('x-forwarded-host') ?? h.get('host') ?? '').toLowerCase();
    }
    catch {
        return false;
    }
}
export function createLeadsRoute(d) {
    const out = (r) => new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json' } });
    return {
        GET: async () => out({ status: 200, body: { pass: !!(await d.account().catch(() => null)) || !!(await d.staff?.().catch(() => false)) } }),
        POST: async (req) => {
            if (!ownPage(req.headers))
                return out(no(403));
            if (isBot(req.headers.get('user-agent'), d.allowHeadless))
                return out(no());
            const text = await readCapped(req, 2048);
            let b;
            try {
                b = JSON.parse(text ?? '');
            }
            catch {
                return out(no(400));
            }
            if (!b || typeof b !== 'object' || Array.isArray(b))
                return out(no(400));
            try {
                return out(await leadOp(d, b));
            }
            catch {
                return out({ status: 503, body: { ok: false } });
            }
        }
    };
}
