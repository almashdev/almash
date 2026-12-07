// REQ-085: what a brand's tick calls, once a day or more: add any new seed posts, then write one post when the cadence allows.
// Never throws: a failure is the result.
import { writeNextPost } from "./pipeline.js";
import { syncSeedTexts } from "./seed.js";
export async function blogTick(d) {
    try {
        const seeded = await syncSeedTexts(d.store, d.seeds);
        return { seeded, write: await writeNextPost({ cfg: d.cfg, store: d.store, ask: d.ask, now: d.now }) };
    }
    catch (e) {
        return { seeded: 0, write: { done: 'error', message: e instanceof Error ? e.message.slice(0, 200) : 'failed' } };
    }
}
