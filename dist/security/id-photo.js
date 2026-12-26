import { createHash } from 'node:crypto';
const EDGE = 1000, SHORT = 480, DARK = 40, BRIGHT = 247, BLUR = 12, CELLS = 10;
/** What is wrong with a grey picture (one byte a pixel, longest side up to 1000), in words for the person. Null when it can be read. */
export function greyProblem(px, w, h) {
    if (Math.min(w, h) < SHORT && Math.max(w, h) < EDGE)
        return 'This photo is too small to read. Take a new one with the ID filling most of the picture.';
    let sum = 0;
    for (const v of px)
        sum += v;
    const mean = sum / px.length;
    if (mean < DARK)
        return 'This photo is too dark to read. Take it again in a bright place.';
    if (mean > BRIGHT)
        return 'This photo is too bright to read. Take it again without the flash.';
    // how sharp the edges are in each part of the picture; the best parts count, so a plain table around the ID does not matter
    const parts = [], cw = Math.floor(w / CELLS), ch = Math.floor(h / CELLS);
    for (let cy = 0; cy < CELLS; cy++)
        for (let cx = 0; cx < CELLS; cx++) {
            let n = 0, s = 0, q = 0;
            for (let y = Math.max(1, cy * ch); y < Math.min(h - 1, (cy + 1) * ch); y++)
                for (let x = Math.max(1, cx * cw); x < Math.min(w - 1, (cx + 1) * cw); x++) {
                    const i = y * w + x, d = 4 * px[i] - px[i - 1] - px[i + 1] - px[i - w] - px[i + w];
                    n++;
                    s += d;
                    q += d * d;
                }
            parts.push(n ? q / n - (s / n) ** 2 : 0);
        }
    const best = parts.sort((a, b) => b - a)[Math.floor(parts.length / 20)];
    return best < BLUR ? 'This photo is blurred. Hold the phone still, wait until the words are sharp, and take it again.' : null;
}
const DAY = 86_400_000, people = new Map();
/**
 * The reason to ask for another photo, or null. `who` is the account or the sale, `side` the part of the ID (front, back, selfie).
 * A side is asked for again once a day: after that it goes to a person. A PDF is not looked at.
 */
export async function idPhotoProblem(sharp, bytes, who, side, now = Date.now()) {
    if (bytes[0] === 0x25 && bytes[1] === 0x50)
        return null;
    let p = people.get(who);
    if (!p || now - p.at > DAY) {
        if (people.size >= 5000)
            for (const k of [...people.keys()].slice(0, 1000))
                people.delete(k);
        people.set(who, p = { at: now, sides: new Set(), seen: new Map() });
    }
    const sum = createHash('sha256').update(bytes).digest('hex');
    let why = [...p.seen].some(([s, h]) => s !== side && h === sum) ? 'This is the same photo as the other one. Choose the photo of this side.' : null;
    if (!why) {
        try {
            const { data, info } = await sharp(bytes).rotate().resize({ width: EDGE, height: EDGE, fit: 'inside', withoutEnlargement: true }).greyscale().raw().toBuffer({ resolveWithObject: true });
            why = greyProblem(data, info.width, info.height);
        }
        catch {
            why = 'This photo could not be opened. Take a new one.';
        }
    }
    if (why && !p.sides.has(side)) {
        p.sides.add(side);
        return why;
    }
    p.seen.set(side, sum);
    return null;
}
