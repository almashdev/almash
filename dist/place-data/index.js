// REQ-081/082: the shared neighbourhood data layer. A brand lists the block ids it wants; the layer returns the cards that
// have real, cited data for the place, with the sources, and hides the rest. One implementation for every brand.
import { BLOCKS, blockById } from "./blocks.js";
export { BLOCKS, blockById } from "./blocks.js";
export { dataset, makeCtx, rowOf } from "./data.js";
export { hhmm, onTorontoTime, ontarioOffset, sunTimes } from "./sun.js";
/** The sections for a place, in the order the brand listed the blocks, and the de-duplicated sources. A block with no sources throws. */
export function placeBoard(c, ids) {
    const sections = [];
    const seen = new Map();
    for (const id of ids) {
        const b = blockById(id);
        if (!b)
            throw new Error(`unknown place-data block ${id}`);
        const o = b.build(c);
        if (!o)
            continue;
        if (!o.sources.length || o.sources.some((s) => !s.name || !s.url))
            throw new Error(`block ${id} has a value with no source`);
        sections.push(o.section);
        for (const s of o.sources)
            seen.set(s.name, s);
    }
    return { sections, sources: [...seen.values()] };
}
export const blockIds = () => BLOCKS.map((b) => b.id);
