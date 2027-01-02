// An email a person on the team writes to a lead (REQ-112, reference platform REQ-1280): in the brand's look, line breaks kept, signed with
// the sender's first name. A transactional reply, so it has no unsubscribe link. SQL: sql/lead-email.sql.tmpl.
import { CONTENT_END, CONTENT_START } from './combine.ts';

export interface LeadEmailBrand {
  name: string; origin: string;
  /** header band colour and the text colour on it */
  accent: string; accentText?: string; logoUrl?: string;
  /** the legal line of the footer */
  footer: string;
}
export interface LeadEmailInput { subject: string; body: string; from: string }

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const color = (c: string | undefined, d: string): string => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : d);
/** "Ann Lee" signs as Ann; a name that is an email address or empty signs with nothing but the brand. */
export const signName = (full: string): string => { const n = full.trim().split(/\s+/)[0] ?? ''; return n.includes('@') ? '' : n; };

export function leadEmail(b: LeadEmailBrand, i: LeadEmailInput): { subject: string; html: string; text: string } {
  const subject = i.subject.replace(/\s+/g, ' ').trim(), body = i.body.replace(/\r/g, '').trim(), sign = [signName(i.from), b.name].filter(Boolean);
  const accent = color(b.accent, '#111827'), on = color(b.accentText, '#ffffff'), site = b.origin.replace(/^https?:\/\//, '');
  const logo = b.logoUrl && /^https:\/\//.test(b.logoUrl) ? `<img src="${esc(b.logoUrl)}" alt="${esc(b.name)}" height="32" style="display:block;height:32px;border:0">` : `<span style="font:700 20px/1.2 Arial,sans-serif;color:${on}">${esc(b.name)}</span>`;
  // a blank line starts a paragraph, a single one stays a line
  const lines = (t: string) => esc(t).replace(/\n/g, '<br>');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:${accent};padding:18px 24px">${logo}</td></tr>
<tr><td style="padding:24px;font:16px/1.55 Arial,sans-serif;color:#111827">
${CONTENT_START}${body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${lines(p)}</p>`).join('\n')}
<p style="margin:20px 0 0">${sign.map(esc).join('<br>')}</p>${CONTENT_END}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font:13px/1.5 Arial,sans-serif;color:#6b7280"><a href="${esc(b.origin)}" style="color:#6b7280">${esc(site)}</a><br>${esc(b.footer)}</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text: `${body}\n\n${sign.join('\n')}\n\n--\n${site}\n${b.footer}\n` };
}

const refused = (e: unknown, refusal?: (e: unknown) => string | null): string | null =>
  refusal ? refusal(e) : e instanceof Error && /^(P0001|22023|friendly)$/.test(String((e as { code?: unknown }).code)) ? e.message : null;

export interface LeadEmailResult { ok: boolean; message: string }
/** What the server action behind the box's address field calls: the brand's own door call for app.lead_email_add. */
export async function addLeadEmail(o: { id: string; email: string; save: (p: Record<string, unknown>) => Promise<unknown>; refusal?: (e: unknown) => string | null }): Promise<LeadEmailResult> {
  try { await o.save({ id: o.id, email: String(o.email ?? '').trim().slice(0, 300) }); return { ok: true, message: 'Saved.' }; }
  catch (e) { const said = refused(e, o.refusal); if (said) return { ok: false, message: said }; throw e; }
}

/** What a brand's server action calls once it knows who is signed in: makes the email and hands it to `send`, the brand's own door call for
 *  app.lead_email_send. A refusal comes back as written; anything else goes up to the action's own error handling. */
export async function sendLeadEmail(o: { brand: LeadEmailBrand; id: string; /** the address the person saw: another one is refused */ to?: string; subject: string; body: string; from: string; send: (p: Record<string, unknown>) => Promise<unknown>; refusal?: (e: unknown) => string | null }): Promise<LeadEmailResult> {
  const subject = String(o.subject ?? '').trim(), body = String(o.body ?? '').trim();
  if (!subject || subject.length > 200) return { ok: false, message: 'Write a subject of up to 200 characters.' };
  if (body.length < 2 || body.length > 20_000) return { ok: false, message: 'Write a message of 2 to 20,000 characters.' };
  try {
    const m = leadEmail(o.brand, { subject, body, from: o.from });
    await o.send({ id: o.id, ...(o.to ? { to: o.to } : {}), subject: m.subject, body, html: m.html, text: m.text });
    return { ok: true, message: 'Sent.' };
  } catch (e) {
    const said = refused(e, o.refusal);
    if (said) return { ok: false, message: said };
    throw e;
  }
}
