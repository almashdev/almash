/** Web addresses inside words a person wrote (a note, a message), so the page and the app can make them links. Only http and https. */
export interface Part { text: string; href?: string }
export function linkParts(words: string): Part[] {
  const out: Part[] = [];
  let at = 0;
  for (const m of words.matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    let url = m[0].replace(/[.,;:!?'’”]+$/, '');
    // a bracket belongs to the sentence unless it was opened inside the address
    while (/[)\]]$/.test(url) && url.split('(').length + url.split('[').length < url.split(')').length + url.split(']').length) url = url.slice(0, -1).replace(/[.,;:!?]+$/, '');
    if (!URL.canParse(url)) continue;
    if (m.index > at) out.push({ text: words.slice(at, m.index) });
    out.push({ text: url, href: url });
    at = m.index + url.length;
  }
  if (at < words.length || !out.length) out.push({ text: words.slice(at) });
  return out;
}
