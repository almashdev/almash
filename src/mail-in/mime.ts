// An email as it was received (raw MIME), read into its headers, words and small files (REQ-112, reference platform REQ-1354 and
// REQ-1380). Strangers write these: every step is one pass over the text, so no message can hold the server up.
export interface Mail { headers: Record<string, string>; from: string; fromName: string; to: string; subject: string; messageId: string; date: Date | null; text: string; automated: boolean; /** Google checked the sender when it arrived (its own header stands first) */ proven: boolean }
interface Part { type: string; head: Record<string, string>; body: string }
export const MAX_MAIL = 3_000_000;
const lower = (s: string) => s.toLowerCase();

function splitHead(raw: string): [string, string] {
  const m = /\r?\n\r?\n/.exec(raw);
  return m ? [raw.slice(0, m.index), raw.slice(m.index + m[0].length)] : [raw, ''];
}
/** The first header of each name, folded lines joined. */
export function headersOf(head: string): Record<string, string> {
  const out: Record<string, string> = Object.create(null) as Record<string, string>;
  let last = '';
  for (const line of head.split(/\r?\n/)) {
    if (/^[ \t]/.test(line)) { if (last) out[last] += ` ${line.trim()}`; continue; }
    const i = line.indexOf(':'), k = i > 0 ? lower(line.slice(0, i).trim()) : '';
    last = k && !(k in out) ? k : '';
    if (last) out[last] = line.slice(i + 1).trim();
  }
  return out;
}
const decode = (bytes: Uint8Array, charset: string): string => { try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return new TextDecoder().decode(bytes); } };
const b64 = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'base64'));
function qp(s: string): Uint8Array {
  const parts: Uint8Array[] = [], src = s.replace(/=\r?\n/g, ''), enc = new TextEncoder();
  let at = 0;
  for (const m of src.matchAll(/=([0-9A-Fa-f]{2})/g)) { parts.push(enc.encode(src.slice(at, m.index)), Uint8Array.of(parseInt(m[1]!, 16))); at = m.index + 3; }
  parts.push(enc.encode(src.slice(at)));
  return new Uint8Array(Buffer.concat(parts));
}
/** Encoded words in a header ("=?UTF-8?Q?Paid?="). */
export const decodeWords = (s: string): string => s.slice(0, 4000).replace(/\?=\s+=\?/g, '?==?').replace(/=\?([\w*-]{1,40})\?([BbQq])\?([^?]*)\?=/g,
  (_, cs: string, e: string, t: string) => decode(lower(e) === 'b' ? b64(t) : qp(t.replace(/_/g, ' ')), cs.split('*')[0]!));
const param = (v: string, name: string) => { const m = new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^";\\s]+))`, 'i').exec(v); return (m?.[1] ?? m?.[2] ?? '').trim(); };

function walk(head: Record<string, string>, body: string, out: Part[], depth = 0): void {
  const ct = head['content-type'] ?? 'text/plain', type = lower(ct.split(';')[0]!.trim());
  if (depth > 5 || out.length >= 40) return;
  if (type === 'message/rfc822') return; // a forwarded email inside this one is not this sender's words
  if (!type.startsWith('multipart/')) { out.push({ type, head, body }); return; }
  const mark = param(ct, 'boundary');
  if (!mark) return;
  // a boundary counts only at the start of a line; what stands before the first one is no part
  for (const chunk of `\n${body}`.split(`\n--${mark}`).slice(1)) {
    if (chunk.startsWith('--')) break;
    const nl = chunk.indexOf('\n');
    if (nl < 0) continue;
    const inner = chunk.slice(nl + 1).replace(/\r$/, ''), [h, b] = /^\r?\n/.test(inner) ? ['', inner.replace(/^\r?\n/, '')] : splitHead(inner);
    walk(headersOf(h), b, out, depth + 1);
  }
}
const textOf = (p: Part): string => {
  const enc = lower(p.head['content-transfer-encoding'] ?? '').trim(), cs = param(p.head['content-type'] ?? '', 'charset');
  return enc === 'base64' ? decode(b64(p.body), cs) : enc === 'quoted-printable' ? decode(qp(p.body), cs) : p.body;
};

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '...', eacute: '\u00e9', egrave: '\u00e8', agrave: '\u00e0', ccedil: '\u00e7' };
const BREAK = new Set(['br', 'p', 'div', 'tr', 'li', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']), SKIP = new Set(['script', 'style', 'head', 'title', 'template']);
/** The words of an HTML part, a new line for each block. */
export function htmlToText(html: string): string {
  const out: string[] = [];
  let skip = '', comment = false;
  for (const [i, part] of html.split('<').entries()) {
    if (comment) { const e = part.indexOf('-->'); if (e < 0) continue; comment = false; out.push(part.slice(e + 3)); continue; }
    if (i > 0 && part.startsWith('!--')) { const e = part.indexOf('-->'); if (e < 0) comment = true; else out.push(part.slice(e + 3)); continue; }
    const name = i === 0 ? '' : lower(/^\/?[a-z][a-z0-9]*/i.exec(part)?.[0] ?? '');
    if (skip) { if (name === `/${skip}`) skip = ''; else continue; } else if (SKIP.has(name)) { skip = name; continue; }
    if (i === 0) { out.push(part); continue; }
    if (BREAK.has(name.replace('/', ''))) out.push('\n'); else if (name) out.push(' ');
    const e = part.indexOf('>');
    if (e >= 0) out.push(part.slice(e + 1));
  }
  return out.join('').replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (m, d?: string, x?: string, n?: string) => {
    if (n) return ENTITY[lower(n)] ?? m;
    const c = d ? Number(d) : parseInt(x!, 16);
    return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' ';
  }).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The one address of a From or To header: what is inside < >, never the name beside it; '' when there is none or more than one. */
export function oneAddress(value: string): string {
  const v = value.slice(0, 2000).replace(/"[^"]*"/g, '').trim(), a = lower(/^[^<>,;@]*<([^<>\s]+)>$/.exec(v)?.[1] ?? v);
  return a.length <= 254 && /^[^@\s<>,;"()]+@[^@\s<>,;"()]+$/.test(a) ? a : '';
}

// Only a result of its own counts, never one written inside a sender's address.
const checked = (v: string) => { const r = v.replace(/"[^"]*"|\([^()]*\)/g, '').split(';').map((x) => x.trim().toLowerCase()); return r[0] === 'mx.google.com' && r.filter((x) => x.startsWith('dmarc=')).map((x) => x.split(/\s/)[0]).join() === 'dmarc=pass'; };
/** Text the database can store: no half of a pair and no control characters. */
export const storable = (s: string, max: number): string => s.slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

/** The email, or null when it is too large, or names no sender or no message id. */
export function readMail(raw: string): Mail | null {
  if (!raw || raw.length > MAX_MAIL) return null;
  const [h, b] = splitHead(raw.replace(/^\uFEFF/, '')), headers = headersOf(h), parts: Part[] = [];
  walk(headers, b, parts);
  const words = parts.filter((p) => !/^attachment/i.test(p.head['content-disposition'] ?? ''));
  const plain = words.filter((p) => p.type === 'text/plain').map(textOf).join('\n').replace(/\r\n/g, '\n').trim();
  const html = words.filter((p) => p.type === 'text/html').map((p) => htmlToText(textOf(p))).join('\n').trim();
  const from = oneAddress(headers.from ?? ''), messageId = (headers['message-id'] ?? '').replace(/[<>\s]/g, '').slice(0, 300), d = headers.date ? new Date(headers.date) : null;
  if (!from || !messageId) return null;
  const subject = decodeWords(headers.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  return { headers, from, fromName: decodeWords((headers.from ?? '').slice(0, 2000).replace(/<[^>]*>\s*$/, '').replace(/"/g, '')).trim().slice(0, 120), to: oneAddress(headers.to ?? ''),
    subject, messageId, date: d && !Number.isNaN(d.getTime()) ? d : null,
    text: html.length > plain.length * 1.2 ? html : plain || html, // a plain part is often only a short version
    proven: checked((headers['authentication-results'] ?? '').slice(0, 5000)),
    // a machine wrote it: nobody waits for an answer (RFC 3834)
    automated: /^auto-/i.test(headers['auto-submitted'] ?? '') || 'x-autoreply' in headers || 'x-autorespond' in headers || /^\s*(automatic reply|auto(matic)?[- ]?(reply|response)|out of (the )?office|réponse automatique)\b/i.test(subject) || /^(bulk|junk|list)$/i.test(headers.precedence ?? '') || 'list-unsubscribe' in headers || /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?|notify)\b/i.test(from) };
}
