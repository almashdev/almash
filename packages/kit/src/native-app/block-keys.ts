import type { Block } from './view';

/** What tells one form of a page from another: its id, what it does and to which record. Null for a block with no form in it. */
function formOf(b: Block): string | null {
  if (b.t === 'form') return `form:${b.id}:${b.submit.act}:${JSON.stringify(b.submit.params ?? {})}`;
  // a form the brand's app draws itself: { t: 'custom', key: 'form', props: { form } }
  if (b.t === 'custom') { const f = b.props?.form as Partial<Extract<Block, { t: 'form' }>> | undefined; return f?.t === 'form' && f.submit ? `${b.key}:${formOf(f as Block)}` : null; }
  if (b.t !== 'card' && b.t !== 'panel') return null;
  for (const x of b.blocks) { const k = formOf(x); if (k) return `${b.t}:${k}`; }
  return null;
}

/** The React keys of a page's blocks. A form keeps its own key wherever it stands: with its place as the key, a page that was read again with one line
 *  more above it threw away what was being typed and the form's own "Saved.", or showed it in the form of another record. */
export function blockKeys(blocks: readonly Block[]): string[] {
  const seen = new Map<string, number>();
  return blocks.map((b, i) => {
    const k = formOf(b);
    if (!k) return String(i);
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n ? `${k}#${n}` : k;
  });
}

/** True when the page is one list with no parts and nothing to fill in: an empty one then says so in the middle of the screen. One empty part
 *  among others is a quiet line, so four empty parts do not read as four headings. */
export function onlyList(blocks: readonly Block[]): boolean {
  const inside = (b: Block): Block[] => (b.t === 'card' || b.t === 'panel' ? [b, ...b.blocks.flatMap(inside)] : [b]);
  const all = blocks.flatMap(inside);
  return all.filter((b) => b.t === 'list').length === 1 && !all.some((b) => b.t === 'form' || b.t === 'card' || b.t === 'panel' || b.t === 'h2' || b.t === 'section');
}
