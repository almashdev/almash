import { AsyncLocalStorage } from 'node:async_hooks';
import { constants, inflateSync } from 'node:zlib';
import { initialsOf, signerOf } from "./model.js";
// The PDFs of a document to sign, made with pdf-lib on the server (loaded only when used): the copy everybody reads
// (the upload with our values printed on it) and the pages of the signed copy (the values and signatures on top). The
// certificate is the kit's (esign/pdf appendCertificate). The same input gives the same bytes.
const lib = () => import('pdf-lib');
const SAFE_NOTES = new Set(['/Text', '/FreeText', '/Line', '/Square', '/Circle', '/Polygon', '/PolyLine', '/Highlight', '/Underline', '/Squiggly', '/StrikeOut', '/Stamp', '/Caret', '/Ink']);
export class PdfRefusal extends Error {
}
/** pdf-lib unpacks every object stream while it reads a file, so a small file could fill the memory. Each stream is unpacked here
 *  first with a limit, just before the reader takes it: 24 MB in one, 60 MB in a file, only the usual packing (Flate). The check
 *  sits on pdf-lib's own two stream readers, so it sees exactly the stream they see; a file cannot dress it up as something else. */
const reading = new AsyncLocalStorage();
let guarded = false;
async function load(bytes) {
    const L = await lib();
    if (!guarded) {
        guarded = true;
        for (const P of [L.PDFObjectStreamParser, L.PDFXRefStreamParser]) {
            const open = P.forStream;
            P.forStream = (s, wait) => {
                const now = reading.getStore();
                if (now) {
                    let f = s.dict.lookup(L.PDFName.of('Filter'));
                    if (f instanceof L.PDFArray && f.size() === 1)
                        f = f.lookup(0);
                    const plain = !f || f === L.PDFName.of('FlateDecode');
                    let size = s.contents.length;
                    if (f && plain)
                        try {
                            size = inflateSync(s.contents, { maxOutputLength: 24 << 20, finishFlush: constants.Z_SYNC_FLUSH }).length;
                        }
                        catch (e) {
                            // a damaged one is the reader's to judge, and counts as a full one
                            size = e.code === 'ERR_BUFFER_TOO_LARGE' ? Infinity : 24 << 20;
                        }
                    now.total += size;
                    if (!plain || now.total > 60 << 20) {
                        now.bad = true;
                        throw new Error('This PDF is packed in a way that is not safe to open.');
                    }
                }
                return open(s, wait);
            };
        }
    }
    const state = { total: 0, bad: false };
    const said = () => new PdfRefusal('This PDF is packed in a way we cannot open safely. Print it to a new PDF and upload that one.');
    try {
        const doc = await reading.run(state, () => L.PDFDocument.load(bytes, { updateMetadata: false }));
        if (state.bad)
            throw said();
        return doc;
    }
    catch (e) {
        throw state.bad ? said() : e;
    }
}
/** Opens an upload: locked, broken and empty files are refused in plain words, and so is one that could not be sent later. */
export async function openUpload(bytes) {
    let pages;
    try {
        pages = (await load(bytes)).getPageCount();
    }
    catch (e) {
        if (e instanceof PdfRefusal)
            throw e;
        throw new PdfRefusal(/encrypt/i.test(e.message) ? 'This PDF is locked with a password. Save a copy without the password and upload that one.' : 'This PDF could not be read. Save it again as a PDF and try once more.');
    }
    if (!pages)
        throw new PdfRefusal('This PDF has no pages.');
    try {
        await sentPdf(bytes, [], new Date(0));
    }
    catch (e) {
        throw e instanceof PdfRefusal ? e : new PdfRefusal('This PDF could not be prepared. Print it to a new PDF and upload that one.');
    }
    return { pages };
}
/** A box from the top left of the page as people see it, to the page's own points: pages may be turned or cropped. */
function spot(pg, f) {
    const c = pg.getCropBox(), turn = ((pg.getRotation().angle % 360) + 360) % 360;
    const W = turn % 180 ? c.height : c.width, H = turn % 180 ? c.width : c.height;
    const x = f.x * W, w = f.w * W, h = f.h * H, bottom = (f.y + f.h) * H;
    // dx to the right and dy up from the box's lower left corner, as seen
    const at = (dx, dy) => {
        const sx = x + dx, down = bottom - dy;
        return turn === 90 ? { x: c.x + down, y: c.y + sx } : turn === 180 ? { x: c.x + c.width - sx, y: c.y + down } : turn === 270 ? { x: c.x + c.width - down, y: c.y + c.height - sx } : { x: c.x + sx, y: c.y + c.height - down };
    };
    return { ...at(0, 0), w, h, turn, at };
}
function lines(text, font, size, max) {
    const out = [];
    let cur = '';
    for (const word of text.split(' ')) {
        if (font.widthOfTextAtSize(word, size) > max)
            return null;
        const next = cur ? `${cur} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > max) {
            out.push(cur);
            cur = word;
        }
        else
            cur = next;
    }
    return [...out, cur];
}
/** Words in a box: as large as fits, on more lines when the box is tall. Words that do not fit are refused, never cut. */
function write(pg, f, text, t, max = 11) {
    const s = spot(pg, f);
    for (let size = Math.min(max, Math.max(6, s.h * 0.72)); size >= 5; size -= 0.5) {
        const ls = lines(text, t.font, size, s.w - 4);
        if (!ls || (ls.length > 1 && ls.length * size * 1.2 > s.h))
            continue;
        const up = Math.max(1.5, (s.h - ls.length * size * 1.2) / 2 + size * 0.28);
        ls.forEach((l, i) => pg.drawText(l, { ...s.at(2, up + (ls.length - 1 - i) * size * 1.2), size, font: t.font, color: t.ink, rotate: t.degrees(s.turn) }));
        return;
    }
    throw new PdfRefusal(`"${text.slice(0, 40)}" does not fit ${f.label ? `"${f.label}"` : 'its place'} on page ${f.page}. Write less${f.who === 'us' ? ', or make the place larger' : ''}.`);
}
function tick(pg, f, t) {
    const s = spot(pg, f), d = Math.min(s.w, s.h) * 0.8, l = (s.w - d) / 2, b = (s.h - d) / 2;
    for (const [a, z] of [[s.at(l, b), s.at(l + d, b + d)], [s.at(l, b + d), s.at(l + d, b)]])
        pg.drawLine({ start: a, end: z, thickness: Math.max(1, d / 9), color: t.ink });
}
/** Makes the PDF's own form fields part of the page, as a reader shows them. Empty ones without a picture go. What somebody filled in
 *  is printed or the PDF is refused: staff saw it in the upload, and the signer would not. (pdf-lib's own flatten stops at the first
 *  field without a picture, draws ticks from the value only, and does not turn or scale a picture.) */
function formOnPage(L, doc) {
    const N = (s) => L.PDFName.of(s), form = doc.getForm(), stale = form.acroForm.dict.lookup(N('NeedAppearances')) === L.PDFBool.True;
    const on = new Map();
    for (const pg of doc.getPages()) {
        const a = pg.node.lookup(N('Annots'));
        if (a instanceof L.PDFArray)
            for (let i = 0; i < a.size(); i++)
                on.set(a.lookup(i), pg);
    }
    const nums = (a) => (a instanceof L.PDFArray ? a.asArray().map((x) => { const n = doc.context.lookup(x); return n instanceof L.PDFNumber ? n.asNumber() : NaN; }) : null);
    for (const f of form.getFields()) {
        const seen = f.acroField.getWidgets().filter((w) => {
            const r = nums(w.dict.lookup(N('Rect'))), flags = w.dict.lookup(N('F')), hidden = flags instanceof L.PDFNumber && !!(flags.asNumber() & (2 | 32));
            return on.has(w.dict) && !hidden && r?.length === 4 && r.every(Number.isFinite) && Math.abs(r[2] - r[0]) > 0.5 && Math.abs(r[3] - r[1]) > 0.5;
        });
        if (!seen.length)
            continue;
        // a value may stand on the parent of a field
        let v;
        f.acroField.ascend((node) => { v ??= node.dict.lookup(N('V')); });
        const filled = !!v && !['()', '<>', '/Off', '[ ]'].includes(String(v));
        const cannot = () => new PdfRefusal(`The form field "${f.getName().slice(0, 60)}" is filled in, but it cannot be printed on the page. Print the PDF to a new PDF and upload that one.`);
        const tickable = f instanceof L.PDFCheckBox || f instanceof L.PDFRadioGroup, words = f instanceof L.PDFTextField || f instanceof L.PDFDropdown || f instanceof L.PDFOptionList;
        if (words && (stale || (filled && seen.some((w) => !w.dict.lookup(N('AP'))))))
            try {
                if (filled)
                    f.acroField.dict.set(N('V'), v);
                f.defaultUpdateAppearances(form.getDefaultFont());
            }
            catch {
                if (filled)
                    throw cannot();
                continue;
            }
        const pictures = seen.map((w) => { const ap = w.dict.lookup(N('AP')); return ap instanceof L.PDFDict ? { w, normal: ap.lookup(N('N')), ref: ap.get(N('N')) } : { w, normal: undefined, ref: undefined }; });
        const draw = (w, ref) => {
            const x = ref instanceof L.PDFRef ? doc.context.lookup(ref) : null;
            if (!(x instanceof L.PDFStream) || !(ref instanceof L.PDFRef))
                return false;
            // the picture's box, turned by its own matrix, fills the place of the field
            const r = nums(w.dict.lookup(N('Rect'))), box = nums(x.dict.lookup(N('BBox'))) ?? [0, 0, r[2] - r[0], r[3] - r[1]], m = nums(x.dict.lookup(N('Matrix'))) ?? [1, 0, 0, 1, 0, 0];
            const xs = [0, 2].flatMap((i) => [1, 3].map((j) => m[0] * box[i] + m[2] * box[j] + m[4])), ys = [0, 2].flatMap((i) => [1, 3].map((j) => m[1] * box[i] + m[3] * box[j] + m[5]));
            const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0;
            if (!(bw > 0 && bh > 0))
                return false;
            const sx = Math.abs(r[2] - r[0]) / bw, sy = Math.abs(r[3] - r[1]) / bh, pg = on.get(w.dict);
            x.dict.set(N('Type'), N('XObject'));
            x.dict.set(N('Subtype'), N('Form'));
            pg.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(sx, 0, 0, sy, Math.min(r[0], r[2]) - x0 * sx, Math.min(r[1], r[3]) - y0 * sy), L.drawObject(pg.node.newXObject('Field', ref)), L.popGraphicsState());
            return true;
        };
        if (tickable) {
            let any = false;
            // the look of a box says which picture shows; without one the value does, on the box that has a picture of that name
            for (const { w, normal } of pictures) {
                const named = normal instanceof L.PDFDict ? normal : null, look = w.dict.lookup(N('AS')) ?? (v instanceof L.PDFName && named?.has(v) ? v : N('Off'));
                const did = draw(w, look instanceof L.PDFName ? named?.get(look) : undefined);
                if (look === N('Off'))
                    continue;
                if (!did)
                    throw cannot();
                any = true;
            }
            // the value says ticked and no box shows it: tick the box that has a picture of that name, or say no
            if (filled && !any) {
                const w = pictures.find(({ normal }) => normal instanceof L.PDFDict && v instanceof L.PDFName && normal.has(v));
                if (!w || !draw(w.w, w.normal.get(v)))
                    throw cannot();
            }
        }
        else if (!pictures.map(({ w, ref }) => draw(w, ref)).every(Boolean) && filled)
            throw cannot();
    }
    doc.catalog.delete(N('AcroForm')); // the fields themselves go with the notes that are not kept, below
}
/** The copy the signer reads: our values printed, the PDF's own form fields made part of the page, nothing in it that runs. */
export async function sentPdf(upload, fields, at) {
    const L = await lib();
    const doc = await load(upload);
    for (const k of ['OpenAction', 'AA', 'AF', 'Outlines'])
        doc.catalog.delete(L.PDFName.of(k));
    const names = doc.catalog.lookup(L.PDFName.of('Names'));
    if (names instanceof L.PDFDict)
        for (const k of ['JavaScript', 'EmbeddedFiles'])
            names.delete(L.PDFName.of(k));
    if (doc.catalog.has(L.PDFName.of('AcroForm')))
        formOnPage(L, doc);
    const t = { font: await doc.embedFont(L.StandardFonts.Helvetica), degrees: L.degrees, ink: L.rgb(0.05, 0.05, 0.08) };
    const pages = doc.getPages();
    for (const pg of pages) {
        pg.node.delete(L.PDFName.of('AA'));
        const notes = pg.node.lookup(L.PDFName.of('Annots'));
        if (!(notes instanceof L.PDFArray)) {
            pg.node.delete(L.PDFName.of('Annots'));
            continue;
        }
        // words and drawings added to the page stay; links, files, sound and anything with an action go
        for (let i = notes.size() - 1; i >= 0; i--) {
            const n = notes.lookup(i);
            if (!(n instanceof L.PDFDict) || !SAFE_NOTES.has(String(n.lookup(L.PDFName.of('Subtype'))))) {
                notes.remove(i);
                continue;
            }
            for (const k of ['A', 'AA', 'PA', 'AF', 'FS'])
                n.delete(L.PDFName.of(k));
        }
    }
    for (const f of fields) {
        const pg = pages[f.page - 1];
        if (!pg || f.who !== 'us' || !f.value)
            continue;
        if (f.kind === 'check')
            tick(pg, f, t);
        else
            write(pg, f, f.value, t);
    }
    doc.setModificationDate(at);
    return doc.save({ useObjectStreams: false });
}
/** The values and signatures of these signers on the copy they read. The places of anyone else stay as they are. */
export async function signedPages(sent, fields, signers, o) {
    const L = await lib();
    const doc = await load(sent);
    const t = { font: await doc.embedFont(L.StandardFonts.Helvetica), degrees: L.degrees, ink: L.rgb(0.05, 0.05, 0.08) };
    const script = { ...t, font: await doc.embedFont(L.StandardFonts.TimesRomanItalic), ink: L.rgb(0.05, 0.1, 0.4) };
    const pages = doc.getPages();
    for (const s of signers) {
        const image = s.drawn ? await doc.embedPng(s.drawn) : null;
        for (const f of fields) {
            const pg = pages[f.page - 1];
            if (!pg || f.who !== 'signer' || signerOf(f) !== s.n)
                continue;
            if (f.kind === 'signature' && image) {
                const b = spot(pg, f), k = Math.min(b.w / image.width, b.h / image.height);
                pg.drawImage(image, { x: b.x, y: b.y, width: image.width * k, height: image.height * k, rotate: L.degrees(b.turn) });
            }
            else if (f.kind === 'signature')
                write(pg, f, s.signedName, script, 26);
            else if (f.kind === 'initials')
                write(pg, f, initialsOf(s.name), script, 16);
            else if (f.kind === 'name')
                write(pg, f, s.name, t);
            else if (f.kind === 'date')
                write(pg, f, s.date, t);
            else if (s.answers[f.id]) {
                if (f.kind === 'check')
                    tick(pg, f, t);
                else
                    write(pg, f, s.answers[f.id], t);
            }
        }
    }
    doc.setTitle(`${o.title}, signed`);
    doc.setModificationDate(o.at);
    return doc.save({ useObjectStreams: false });
}
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** The drawn signature as the page's canvas makes it: a PNG of up to 1200 by 600 with colour and transparency. Everything else
 *  in the file is left out, and an empty pad is no signature. Null when it is not one. No picture library is needed. */
export function drawnSignature(bytes) {
    const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (b.length > 600_000 || b.length < 60 || !b.subarray(0, 8).equals(PNG))
        return null;
    const keep = [PNG], data = [];
    let w = 0, h = 0, ended = false;
    for (let at = 8; at + 12 <= b.length && !ended;) {
        const n = b.readUInt32BE(at), kind = b.toString('latin1', at + 4, at + 8), end = at + 12 + n;
        if (end > b.length)
            return null;
        if (kind === 'IHDR') {
            if (w || n !== 13)
                return null;
            w = b.readUInt32BE(at + 8);
            h = b.readUInt32BE(at + 12);
            // 8 bits, colour with transparency, not interlaced: what a canvas writes
            if (!w || !h || w > 1200 || h > 600 || b[at + 16] !== 8 || b[at + 17] !== 6 || b[at + 18] || b[at + 19] || b[at + 20])
                return null;
        }
        else if (!w)
            return null;
        if (kind === 'IDAT')
            data.push(b.subarray(at + 8, at + 8 + n));
        if (kind === 'IEND')
            ended = true;
        if (kind === 'IHDR' || kind === 'IDAT' || kind === 'IEND')
            keep.push(b.subarray(at, end));
        at = end;
    }
    if (!ended || !data.length)
        return null;
    const size = h * (1 + w * 4);
    let raw;
    try {
        raw = inflateSync(Buffer.concat(data), { maxOutputLength: size });
    }
    catch {
        return null;
    }
    if (raw.length !== size)
        return null;
    // a pad nobody drew on is all zeros, whatever the row filter
    let ink = 0;
    for (let y = 0; y < h && ink < 40; y++)
        for (let x = 1, o = y * (1 + w * 4); x <= w * 4 && ink < 40; x++)
            if (raw[o + x])
                ink++;
    return ink < 40 ? null : new Uint8Array(Buffer.concat(keep));
}
