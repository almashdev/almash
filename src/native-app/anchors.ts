// In-screen anchors: a block may carry `id`; a `to` of "#id" (or "<this path>#id") scrolls to it instead of opening a screen,
// and a screen opened with "/path#id" scrolls there when it has loaded. Pure, no React Native.
import type { Block } from './view';

/** "/a/b?x=1#id" -> { path: "/a/b?x=1", hash: "id" }. */
export function splitHash(to: string): { path: string; hash: string } {
  const i = to.indexOf('#');
  return i < 0 ? { path: to, hash: '' } : { path: to.slice(0, i), hash: to.slice(i + 1) };
}
/** The anchor id when `to` points inside the screen at `here` ("#id" or "<here>#id"); else null. Query strings are ignored for the comparison. */
export function localAnchor(to: string, here: string): string | null {
  const { path, hash } = splitHash(to);
  if (!hash) return null;
  const bare = (p: string) => p.split('?')[0] ?? '';
  return path === '' || bare(path) === bare(here) ? hash : null;
}
/** The index of the top level block with this id (a title block, when the doc has a title, shifts rows by `offset`). */
export function anchorIndex(blocks: Block[], id: string, offset = 0): number {
  const i = blocks.findIndex((b) => b.id === id);
  return i < 0 ? -1 : i + offset;
}
