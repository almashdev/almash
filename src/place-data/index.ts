// REQ-081/082: the shared neighbourhood data layer. A brand lists the block ids it wants; the layer returns the cards that
// have real, cited data for the place, with the sources, and hides the rest. One implementation for every brand.
import { BLOCKS, blockById } from './blocks.ts';
import type { BlockOut, Ctx, Source } from './types.ts';
import type { VizSection } from '../seo-viz/types.ts';
export { BLOCKS, blockById } from './blocks.ts';
export { dataset, makeCtx, rowOf } from './data.ts';
export { hhmm, onTorontoTime, ontarioOffset, sunTimes } from './sun.ts';
export type { Block, BlockOut, Ctx, Dataset, PlaceRef, Source } from './types.ts';

/** The sections for a place, in the order the brand listed the blocks, and the de-duplicated sources. A block with no sources throws. */
export function placeBoard(c: Ctx, ids: readonly string[]): { sections: VizSection[]; sources: Source[] } {
  const sections: VizSection[] = []; const seen = new Map<string, Source>();
  for (const id of ids) {
    const b = blockById(id); if (!b) throw new Error(`unknown place-data block ${id}`);
    const o: BlockOut | null = b.build(c); if (!o) continue;
    if (!o.sources.length || o.sources.some((s) => !s.name || !s.url)) throw new Error(`block ${id} has a value with no source`);
    sections.push(o.section); for (const s of o.sources) seen.set(s.name, s);
  }
  return { sections, sources: [...seen.values()] };
}
export const blockIds = (): string[] => BLOCKS.map((b) => b.id);
