// The Almash email theme: one layout for every email this site sends (transactional, staff, hiring). Table based, inline
// styled, single column, 600px. Structure ported from the CarmaCars email layout (emails/src/layout.mjs: blocks p, h,
// small, rule, facts, button); the brand is Almash's own: red wordmark on black, cream page, DM Sans with system fallbacks.
export const BRAND = { name: 'Almash', red: '#C0392B', black: '#000000', cream: '#F5F0EB', ink: '#111111', mid: '#5E5A55', rule: '#E2DCD4', white: '#FFFFFF' } as const;
const FONT = "'DM Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const WORDMARK = "'Pacifico', 'Brush Script MT', 'Segoe Script', cursive";
const PAD = 36;

export type Block =
  | { p: string } | { h: string } | { small: string } | { rule: true }
  | { facts: Array<[label: string, value: string | null | undefined]> }
  | { button: { label: string; href: string } }
  | { quote: string };

export interface EmailDef { subject: string; preheader: string; blocks: Block[] }
export interface Footer { origin: string; legalEntity: string; mailingAddress: string; location: string; unsubscribeUrl?: string; reason: string }
export interface Rendered { subject: string; html: string; text: string }

export const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// **bold** is the only inline mark; everything a person typed is escaped first
const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong style="font-weight:700;">$1</strong>').replace(/\n/g, '<br>');
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1');
const safeHref = (h: string) => (/^https:\/\/[^\s"<>]+$/.test(h) ? h : '#');
const section = (inner: string, bottom = 24) => `<tr><td style="padding:0 ${PAD}px ${bottom}px ${PAD}px;">${inner}</td></tr>\n`;

function blockHtml(b: Block): string {
  if ('p' in b) return section(`<p style="margin:0;font-family:${FONT};font-size:16px;line-height:26px;color:${BRAND.ink};">${inline(b.p)}</p>`, 20);
  if ('h' in b) return section(`<h2 style="margin:8px 0 0 0;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:${BRAND.ink};">${inline(b.h)}</h2>`, 12);
  if ('small' in b) return section(`<p style="margin:0;font-family:${FONT};font-size:13px;line-height:21px;color:${BRAND.mid};">${inline(b.small)}</p>`, 20);
  if ('rule' in b) return section(`<div style="border-top:1px solid ${BRAND.rule};font-size:0;line-height:0;height:0;">&nbsp;</div>`, 24);
  if ('quote' in b) return section(`<div style="border-left:3px solid ${BRAND.red};padding:4px 0 4px 16px;font-family:${FONT};font-size:15px;line-height:24px;color:${BRAND.ink};">${inline(b.quote)}</div>`, 24);
  if ('button' in b) return section(`<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${BRAND.red}" style="background-color:${BRAND.red};border-radius:999px;">` +
    `<a href="${safeHref(b.button.href)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:${BRAND.white};text-decoration:none;">${escapeHtml(b.button.label)}</a></td></tr></table>`, 28);
  const rows = b.facts.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) =>
    `<tr><td width="36%" valign="top" style="width:36%;padding:11px 12px 11px 0;border-bottom:1px solid ${BRAND.rule};font-family:${FONT};font-size:14px;line-height:22px;color:${BRAND.mid};">${escapeHtml(k)}</td>` +
    `<td valign="top" style="padding:11px 0;border-bottom:1px solid ${BRAND.rule};font-family:${FONT};font-size:15px;line-height:22px;color:${BRAND.ink};font-weight:600;word-break:break-word;">${inline(String(v))}</td></tr>`).join('\n');
  return rows ? section(`<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid ${BRAND.rule};">\n${rows}\n</table>`, 28) : '';
}

function blockText(b: Block): string {
  if ('p' in b) return plain(b.p);
  if ('h' in b) return plain(b.h).toUpperCase();
  if ('small' in b) return plain(b.small);
  if ('rule' in b) return '----';
  if ('quote' in b) return plain(b.quote).split('\n').map((l) => `> ${l}`).join('\n');
  if ('button' in b) return `${b.button.label}: ${safeHref(b.button.href)}`;
  return b.facts.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}: ${plain(String(v))}`).join('\n');
}

/** One email in the Almash theme. The footer carries the legal line, the address and, for marketing, the unsubscribe link. */
export function renderEmail(def: EmailDef, f: Footer): Rendered {
  const legal = [f.legalEntity || BRAND.name, f.mailingAddress || f.location].filter(Boolean).join(', ');
  const unsub = f.unsubscribeUrl ? ` <a href="${safeHref(f.unsubscribeUrl)}" style="color:${BRAND.mid};text-decoration:underline;">Unsubscribe</a>` : '';
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(def.subject)}</title></head>
<body style="margin:0;padding:0;background-color:${BRAND.cream};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(def.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${BRAND.cream}" style="background-color:${BRAND.cream};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:${BRAND.white};">
<tr><td bgcolor="${BRAND.black}" style="background-color:${BRAND.black};padding:26px ${PAD}px;"><a href="${safeHref(f.origin)}" style="font-family:${WORDMARK};font-size:30px;line-height:36px;color:${BRAND.red};text-decoration:none;">${BRAND.name}</a></td></tr>
<tr><td style="height:32px;font-size:0;line-height:0;">&nbsp;</td></tr>
<!--almash:content-->
${def.blocks.map(blockHtml).join('')}<!--/almash:content-->
<tr><td bgcolor="${BRAND.cream}" style="background-color:${BRAND.cream};padding:22px ${PAD}px;font-family:${FONT};font-size:12px;line-height:19px;color:${BRAND.mid};">
${escapeHtml(legal)}<br>${escapeHtml(f.reason)}${unsub}<br><a href="${safeHref(f.origin)}" style="color:${BRAND.mid};text-decoration:underline;">${escapeHtml(f.origin.replace(/^https:\/\//, ''))}</a>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${def.blocks.map(blockText).filter(Boolean).join('\n\n')}\n\n--\n${legal}\n${f.reason}${f.unsubscribeUrl ? `\nUnsubscribe: ${f.unsubscribeUrl}` : ''}\n${f.origin}\n`;
  return { subject: def.subject, html, text };
}
