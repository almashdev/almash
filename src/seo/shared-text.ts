// How much of a page's text its sibling also has (REQ-112, reference platform REQ-1045): two pages of one kind (the same item in
// the next town, the next model) that say the same words look copied to a search engine. Measured in three-word phrases, on
// the whole page and on its own text: the page without the blocks every page of the site has. Pure; bin/page-duplication.mjs
// reads the pages of a running site.

const ENTITY: Record<string, string> = { amp: '&', '#x27': "'", '#39': "'", quot: '"', nbsp: ' ' };
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&([a-z]+|#x?[0-9a-f]+);/gi, (_, e: string) => ENTITY[e.toLowerCase()] ?? ' ').replace(/\s+/g, ' ').trim().toLowerCase();

/** The parts of a page's main content, one for each h2 (the first is what stands above it), as plain lower-case text. */
export function pageSections(html: string): string[] {
  const main = /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? html;
  return main.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|template|svg|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, ' ')
    .split(/(?=<h2\b)/i).map(text).filter(Boolean);
}

const words = (t: string) => t.match(/[\p{L}\p{N}']+/gu) ?? [];
export const phrases = (t: string): Set<string> => { const w = words(t); return new Set(w.slice(2).map((_, i) => w.slice(i, i + 3).join(' '))); };

/** The share (0 to 1) of a's three-word phrases that b has too. */
export function sharedShare(a: string, b: string): number {
  const x = phrases(a), y = phrases(b);
  return x.size ? [...x].filter((g) => y.has(g)).length / x.size : 0;
}

/** The sections found word for word on more than half of at least 6 pages of different kinds: the site's own blocks, no page's text. */
export function siteBlocks(pages: ReadonlyArray<{ kind: string; sections: readonly string[] }>): Set<string> {
  const on = new Map<string, Set<string>>(), kinds = new Set(pages.map((p) => p.kind));
  if (pages.length < 6 || kinds.size < 3) return new Set();
  for (const p of pages) for (const s of new Set(p.sections)) (on.get(s) ?? on.set(s, new Set()).get(s)!).add(p.kind);
  return new Set([...on].filter(([, k]) => k.size > kinds.size / 2).map(([s]) => s));
}

export interface Compared { a: string; b: string; words: number; whole: number; own: number; ownWords: number }
export function comparePages(a: { path: string; sections: readonly string[] }, b: { path: string; sections: readonly string[] }, blocks: ReadonlySet<string> = new Set()): Compared {
  const own = (s: readonly string[]) => s.filter((x) => !blocks.has(x)).join(' ');
  return { a: a.path, b: b.path, words: words(a.sections.join(' ')).length, whole: sharedShare(a.sections.join(' '), b.sections.join(' ')),
    own: sharedShare(own(a.sections), own(b.sections)), ownWords: words(own(a.sections)).length };
}
