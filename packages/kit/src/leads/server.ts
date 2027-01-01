import { readCapped } from '../lens/server.ts';
import { isBot, pageField } from '../track/shared.ts';
import { browserMark, cleanContact, formName, phoneOf, type GateKind } from './model.ts';

// The one public route of this part (REQ-123), at /api/leads. GET: is this person asked for a number at all? POST: a contact
// typed into a form, the form sent, a number given to the phone box, a count of the box. Only requests from the site's own
// pages; robots and staff are left out; every write has a limit. The database (sql/leads.sql.tmpl) makes the leads.
export interface LeadsDeps {
  /** the brand's one database call: lead_typed, lead_form_done, lead_forget, lead_phone, lead_box_count, lead_look */
  rpc: <T>(name: 'lead_typed' | 'lead_form_done' | 'lead_forget' | 'lead_phone' | 'lead_box_count' | 'lead_look', p: Record<string, unknown>) => Promise<T>;
  /** the forms this site has; `finish` false: never an email about it (a form a shop or a staff member fills) */
  forms: Record<string, { finish: boolean }>;
  /** the daily anonymous visitor key (security/rate.ts addressKey) */
  visitor: () => Promise<string>;
  /** the signed-in person's id, or null */
  account: () => Promise<string | null>;
  staff?: () => Promise<boolean>;
  limit: (action: string, max: number, window: string) => Promise<boolean>;
  /** a new lead came in: tell the team */
  onLead?: (id: string, form: string) => Promise<void>;
  allowHeadless?: boolean;
  /** this site's public pages of one item whose path holds a record id, such as /^\/ask\/[0-9a-f-]{36}$/: kept as they are.
   *  Every other path has ids and keys masked before it is stored (REQ-112). Never match a page that a link opens without sign-in. */
  publicPage?: RegExp;
}
export type LeadOp = { status: number; body: Record<string, unknown> };
const no = (status = 204): LeadOp => ({ status, body: {} });
const about = (v: unknown, keep?: RegExp): string | null => { if (typeof v === 'string' && v.length <= 200 && keep?.test(v)) return v; const p = typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? pageField(v, 200) : null; return p ?? null; };

/** One write, from the website's route or from the phone app's own API. */
export async function leadOp(d: LeadsDeps, b: Record<string, unknown>): Promise<LeadOp> {
  const browser = browserMark(b.mark);
  if (!browser || (await d.staff?.())) return no();
  const base = async () => ({ browser, visitor: await d.visitor(), account_id: await d.account() });
  if (b.op === 'typed') {
    const form = formName(b.form);
    if (!form || !Object.hasOwn(d.forms, form) || !(await d.limit('lead-typed', 30, '1 hour'))) return no();
    await d.rpc('lead_typed', { ...(await base()), form, about: about(b.about, d.publicPage) ?? about(b.page, d.publicPage), finish: d.forms[form]!.finish, ...cleanContact(b) });
    return no();
  }
  if (b.op === 'sent') {
    const form = formName(b.form);
    if (form && Object.hasOwn(d.forms, form) && (await d.limit('lead-sent', 60, '1 hour'))) await d.rpc('lead_form_done', { browser, form });
    return no();
  }
  if (b.op === 'forget') {
    if (await d.limit('lead-sent', 60, '1 hour')) await d.rpc('lead_forget', { browser });
    return no();
  }
  if (b.op === 'look') {
    // somebody stayed on one item (kit supplier-leads): a lead only when the database already knows how to reach them
    const page = about(b.about, d.publicPage) ?? about(b.page, d.publicPage);
    if (!page || !(await d.limit('lead-look', 30, '1 hour'))) return no();
    const r = await d.rpc<{ ok: boolean; id?: string; new?: boolean }>('lead_look', { ...(await base()), about: page });
    if (r?.new && r.id) await d.onLead?.(r.id, 'long_look');
    return no();
  }
  const kind: GateKind | null = b.kind === 'photos' || b.kind === 'dates' ? b.kind : null;
  if (!kind) return no(400);
  if (b.op === 'count') {
    if (['shown', 'skipped', 'closed'].includes(String(b.e)) && (await d.limit('lead-box', 60, '1 hour'))) await d.rpc('lead_box_count', { kind, e: b.e });
    return no();
  }
  if (b.op !== 'phone') return no(400);
  const phone = phoneOf(b.phone);
  if (!phone) return { status: 400, body: { ok: false, message: 'Enter your number with the area code.' } };
  if (!(await d.limit('lead-phone', 10, '1 hour'))) return { status: 429, body: { ok: false, message: 'That is a lot of tries. Wait a while, or skip it.' } };
  const r = await d.rpc<{ id: string | null; new: boolean }>('lead_phone', { ...(await base()), kind, phone, offers: b.offers === true, about: about(b.about, d.publicPage) ?? about(b.page, d.publicPage) });
  if (r?.new && r.id) await d.onLead?.(r.id, kind === 'dates' ? 'dates_box' : 'photo_box');
  return { status: 200, body: { ok: true } };
}
/** Sent by a page of this site: a browser says so in Sec-Fetch-Site, an older one in Origin. */
function ownPage(h: Headers): boolean {
  const site = h.get('sec-fetch-site');
  if (site) return site.toLowerCase() === 'same-origin';
  try { return new URL(h.get('origin') ?? '').host.toLowerCase() === (h.get('x-forwarded-host') ?? h.get('host') ?? '').toLowerCase(); } catch { return false; }
}
export function createLeadsRoute(d: LeadsDeps): { GET: (req: Request) => Promise<Response>; POST: (req: Request) => Promise<Response> } {
  const out = (r: LeadOp) => new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status, headers: { 'cache-control': 'no-store', 'content-type': 'application/json' } });
  return {
    GET: async () => out({ status: 200, body: { pass: !!(await d.account().catch(() => null)) || !!(await d.staff?.().catch(() => false)) } }),
    POST: async (req) => {
      if (!ownPage(req.headers)) return out(no(403));
      if (isBot(req.headers.get('user-agent'), d.allowHeadless)) return out(no());
      const text = await readCapped(req, 2048);
      let b: unknown;
      try { b = JSON.parse(text ?? ''); } catch { return out(no(400)); }
      if (!b || typeof b !== 'object' || Array.isArray(b)) return out(no(400));
      try { return out(await leadOp(d, b as Record<string, unknown>)); } catch { return out({ status: 503, body: { ok: false } }); }
    }
  };
}
