// What a read of a page that carries our listing or link says (0041, REQ-112). A page a server can read either has our site on it
// or not; a page that hides its content (most big platforms draw it with a script, or refuse a server) is 'unreadable' and is
// left to a person, never guessed.
export type PageCheck = 'same' | 'gone' | 'no_link' | 'unreadable';
export function readPresence(p: { kind: string; site: string; status: number; html: string }): PageCheck {
  if (p.status === 404 || p.status === 410) return 'gone';
  if (p.status < 200 || p.status >= 300) return 'unreadable';
  // an answer we published has no link in it: a page with words on it still stands
  if (p.kind === 'post') return wordCount(p.html) > 100 ? 'same' : 'unreadable';
  const host = new URL(p.site).hostname.replace(/^www\./, '').replace(/\./g, '\\.');
  const ours = `(?<![\\w.-])(?:www\\.)?${host}(?![\\w.-]*\\w)`;
  if (p.kind !== 'backlink') return new RegExp(ours, 'i').test(p.html) ? 'same' : 'unreadable';
  if (new RegExp(`href\\s*=\\s*["']?[^"'>\\s]{0,500}${ours}`, 'i').test(p.html)) return 'same';
  // a page with real text and no link; a near-empty page is drawn by a script. The database calls it lost only when the
  // link was seen there before.
  return wordCount(p.html) > 100 ? 'no_link' : 'unreadable';
}

/** The words a reader sees, in one pass (a stranger's page of 3 MB may hold anything). */
function wordCount(html: string): number {
  let n = 0, skip = '';
  for (const part of html.split('<')) {
    const name = /^\/?[a-z]+/i.exec(part)?.[0].toLowerCase() ?? '';
    if (skip) { if (name !== `/${skip}`) continue; skip = ''; } else if (name === 'script' || name === 'style') { skip = name; continue; }
    const at = part.indexOf('>');
    if (at >= 0) n += part.slice(at + 1).split(/\s+/).filter(Boolean).length;
  }
  return n;
}
