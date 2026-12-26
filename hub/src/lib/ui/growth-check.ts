// What a read of a page that carries our listing or link says (0041, REQ-112). A page a server can read either has our site on it
// or not; a page that hides its content (most big platforms draw it with a script, or refuse a server) is 'unreadable' and is
// left to a person, never guessed.
export type PageCheck = 'same' | 'gone' | 'no_link' | 'unreadable';
export function readPresence(p: { kind: string; site: string; status: number; html: string }): PageCheck {
  if (p.status === 404 || p.status === 410) return 'gone';
  if (p.status < 200 || p.status >= 300) return 'unreadable';
  const host = new URL(p.site).hostname.replace(/^www\./, '').replace(/\./g, '\\.');
  const ours = `(?<![\\w.-])(?:www\\.)?${host}(?![\\w.-]*\\w)`;
  if (p.kind !== 'backlink') return new RegExp(ours, 'i').test(p.html) ? 'same' : 'unreadable';
  if (new RegExp(`href\\s*=\\s*["']?[^"'>\\s]*${ours}`, 'i').test(p.html)) return 'same';
  // a page with real text and no link lost it; a near-empty page is drawn by a script
  const text = p.html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return text.length > 600 ? 'no_link' : 'unreadable';
}
