import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { SIGN_MAIL_SAMPLE, SIGN_MAILS, signMailWords, type SignMailCode } from './emails.ts';
import { fillKnown, findFields, notPrintable, onPage, problems, readFields, shareOut, signDay, stateLine, withoutSigner, type DocRow, type Field, type SignerRow } from './model.ts';
import { readPages, type PdfDoc } from './pdf-view.ts';
import { samplePdf } from './sample.ts';
import { drawnSignature, openUpload, sentPdf, signedPages } from './stamp.ts';

// Documents to sign: the places found in a PDF, who they belong to, what a saved place may hold, and the PDFs.
const { getDocument } = (await import('pdfjs-dist/legacy/build/pdf.mjs' as string)) as { getDocument(o: object): { promise: Promise<PdfDoc> } };
const open = (b: Uint8Array) => getDocument({ data: new Uint8Array(b), isEvalSupported: false, verbosity: 0 }).promise;
const AT = new Date('2027-01-05T15:00:00Z');
const place = (p: Partial<Field>): Field => ({ id: 'f1', kind: 'text', who: 'signer', page: 1, x: 0.2, y: 0.4, w: 0.3, h: 0.03, ...p });
const one = [{ name: 'Sam Sample', email: 'sam@example.test' }], two = [...one, { name: 'Pat Press', email: 'pat@example.test' }];

describe('finding the places', () => {
  it('finds the form fields and the lines, names them and knows their kind', async () => {
    const got = findFields(await readPages(await open(await samplePdf())));
    assert.deepEqual(got.map((f) => [f.page, f.kind, f.label]), [[1, 'text', 'Business name'], [1, 'check', 'Own vehicle'], [1, 'text', 'Email'], [1, 'text', 'Home address'], [1, 'signature', 'Signature'], [1, 'date', 'Date'], [2, 'initials', 'Initials']]);
    assert.equal(new Set(got.map((f) => f.id)).size, 7);
    assert.deepEqual(readFields(got), got);
    const known = fillKnown(got, { email: 'sam@example.test', business: 'Sample Plumbing' });
    assert.deepEqual(known.filter((f) => f.who === 'us').map((f) => f.value), ['Sample Plumbing', 'sam@example.test']);
    assert.equal(known.find((f) => f.label === 'Home address')!.who, 'signer');
  });
  it('finds a caption under its line, and a label with room beside it', () => {
    const item = (str: string, x: number, y: number, w: number) => ({ str, x, y, w, h: 10 });
    assert.deepEqual(findFields([{ w: 600, h: 800, items: [item('______________', 60, 300, 140), item('Signature', 60, 286, 50), item('Print name:', 60, 200, 60), item('Date signed 5 May', 60, 100, 90)] }]).map((f) => f.kind), ['signature', 'name']);
  });
  it('shares the signature lines out, with the name and date beside each', () => {
    const fields = [place({ id: 'a', kind: 'signature', y: 0.5 }), place({ id: 'b', kind: 'date', y: 0.54 }), place({ id: 'c', kind: 'signature', y: 0.7 }), place({ id: 'd', kind: 'name', y: 0.74 }), place({ id: 'e', y: 0.72 })];
    assert.deepEqual(shareOut(fields, 2).map((f) => f.n ?? 0), [0, 0, 1, 1, 0]);
    assert.deepEqual(shareOut(fields, 1), fields);
  });
});

describe('places as they are saved', () => {
  it('stay inside the page and hold known keys only', () => {
    assert.deepEqual([onPage(place({ x: 0.9, y: -1 })).x, onPage(place({ x: 0.9, y: -1 })).y], [0.7, 0]);
    assert.deepEqual(readFields([{ ...place({ value: 'not kept', n: 3 }), extra: 1 }]), [place({ n: 3, required: true })]);
    assert.equal(readFields([place({ kind: 'signature', who: 'us' })])![0]!.who, 'signer');
    for (const bad of ['x', [null], [{ ...place({}), id: 'A B' }], [{ ...place({}), kind: 'toString' }], [{ ...place({}), x: '1' }], [{ ...place({}), n: 10 }], [{ ...place({}), n: '1' }]]) assert.equal(readFields(bad), null);
  });
  it('says what stops the sending', () => {
    assert.deepEqual(problems([], one), ['Add a place for the signature.']);
    assert.match(problems([place({ kind: 'signature' }), place({ id: 'f2', who: 'us' })], one)[0]!, /^One place of ours is empty/);
    assert.deepEqual(problems([place({ kind: 'signature' })], one), []);
    assert.deepEqual(problems([place({ kind: 'signature' })], two), ['Add a place for the signature of Pat Press.']);
    assert.match(problems([place({ kind: 'signature' })], [{ name: '', email: '' }])[0]!, /^Enter the name and email/);
  });
  it('a signer taken off takes their places, and the next one moves up', () => {
    assert.deepEqual(withoutSigner([place({ id: 'a' }), place({ id: 'b', n: 1 }), place({ id: 'c', n: 2 }), place({ id: 'd', who: 'us' })], 1).map((f) => [f.id, f.n ?? 0]), [['a', 0], ['c', 1], ['d', 0]]);
    assert.deepEqual(withoutSigner([place({ id: 'a' }), place({ id: 'd', who: 'us' })], 0).map((f) => f.id), ['d']);
  });
  it('refuses a letter the PDF cannot print', () => { assert.equal(notPrintable('Zoë O\u2019Neil'), null); assert.equal(notPrintable('Łukasz'), 'Ł'); });
  it('says where it stands', () => {
    const s = (name: string, signed: boolean) => ({ name, signed_at: signed ? '2027-01-05T15:00:00Z' : null, opened_at: null, link_until: '2027-01-19T15:00:00Z' }) as SignerRow;
    const d = { state: 'part', signers: [s('Una', true), s('Duo', false)] } as unknown as DocRow;
    assert.equal(stateLine(d, 'America/Toronto'), '1 of 2 signed, waiting for Duo');
    assert.equal(stateLine({ ...d, state: 'expired' }, 'America/Toronto'), 'The link ended January 19, 2027, 1 of 2 signed');
    // late in the evening it is still that day where the business is; a plain date does not move
    assert.equal(signDay('2027-01-06T03:00:00Z', 'America/Toronto'), 'January 5, 2027');
    assert.equal(signDay('2027-01-06', 'America/Toronto'), 'January 6, 2027');
  });
});

describe('the PDFs', () => {
  const fields = [place({ id: 'u', who: 'us', value: 'Sample Plumbing' }), place({ id: 'a', y: 0.5 }), place({ id: 's', kind: 'signature', y: 0.6, h: 0.05 }), place({ id: 'd', kind: 'date', y: 0.7 }), place({ id: 'c', kind: 'check', y: 0.8, w: 0.03 }), place({ id: 't', kind: 'signature', x: 0.6, y: 0.6, h: 0.05, n: 1 })];
  const sam = { n: 0, name: 'Sam Sample', signedName: 'Sam Sample', date: 'January 5, 2027', answers: { a: '12 King St', c: 'yes' } }, pat = { n: 1, name: 'Pat Press', signedName: 'Pat Press', date: 'January 6, 2027', answers: {} }, o = { title: 'Sample', at: AT };
  // the value sits in its place as the page is seen, also when the page is turned or cropped
  for (const turn of [0, 90, 180, 270]) it(`prints each value of each signer in its place, page turned ${turn}`, async () => {
    const [page] = await readPages(await open(await signedPages(await sentPdf(await samplePdf({ turn }), fields, AT), fields, [sam, pat], o)));
    for (const [text, id] of [['Sample Plumbing', 'u'], ['12 King St', 'a'], ['Sam Sample', 's'], ['January 5, 2027', 'd'], ['Pat Press', 't']] as const) {
      const it = page!.items.find((i) => i.str === text)!, f = fields.find((x) => x.id === id)!;
      assert.ok(it, text);
      assert.ok(Math.abs(it.x / page!.w - f.x) < 0.006, text);
      const down = 1 - it.y / page!.h;
      assert.ok(down > f.y && down < f.y + f.h, text);
    }
    assert.deepEqual(page!.widgets, []);
  });
  it('leaves the places of somebody who has not signed empty', async () => {
    const [page] = await readPages(await open(await signedPages(await sentPdf(await samplePdf(), fields, AT), fields, [sam], o)));
    assert.equal(page!.items.some((i) => i.str === 'Pat Press'), false);
  });
  it('follows a cropped page', async () => {
    const doc = await PDFDocument.load(await samplePdf());
    doc.getPage(0).setCropBox(100, 100, 400, 500);
    const [page] = await readPages(await open(await sentPdf(await doc.save(), fields, AT)));
    assert.equal(page!.w, 400);
    assert.ok(Math.abs(page!.items.find((i) => i.str === 'Sample Plumbing')!.x / 400 - 0.2) < 0.006);
  });
  it('makes the same bytes from the same input, so a repeated job files the same copy', async () => {
    const sent = await sentPdf(await samplePdf(), fields, AT);
    assert.ok(Buffer.from(await signedPages(sent, fields, [sam, pat], o)).equals(Buffer.from(await signedPages(sent, fields, [sam, pat], o))));
  });
  it('refuses words that do not fit and a file that is not a PDF', async () => {
    const sent = await sentPdf(await samplePdf(), fields, AT);
    await assert.rejects(signedPages(sent, fields, [{ ...sam, answers: { a: 'a very long answer '.repeat(20).trim() } }], o), /does not fit/);
    await assert.rejects(openUpload(Buffer.from('%PDF-1.7 broken')), /could not be read|no pages/);
    assert.deepEqual(await openUpload(await samplePdf()), { pages: 2 });
    // a small file that unpacks to a very large one, and packing we cannot measure
    const packed = (dict: string, body: Buffer) => Buffer.concat([Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /ObjStm /N 0 /First 0 ${dict} >>\nstream\n`), body, Buffer.from('\nendstream\nendobj\n')]);
    const big = deflateSync(Buffer.alloc(30 << 20));
    await assert.rejects(openUpload(packed('/Filter /FlateDecode', deflateSync(Buffer.alloc(1000)))), /could not be read/);
    await assert.rejects(openUpload(packed('/Filter /FlateDecode', big)), /packed in a way/);
    await assert.rejects(openUpload(packed('/Filter /FlateDecode /Note (1 0 obj)', big)), /packed in a way/, 'a file cannot dress its stream up');
    await assert.rejects(openUpload(packed(`/Filter /FlateDecode ${' '.repeat(9000)}`, big)), /packed in a way/);
    await assert.rejects(openUpload(packed('/Filter [/FlateDecode /FlateDecode]', deflateSync(Buffer.alloc(10)))), /packed in a way/);
    await assert.rejects(openUpload(packed('/Filter /LZWDecode', Buffer.alloc(9))), /packed in a way/);
  });
  it('sends no link, file or action that was hidden in the upload', async () => {
    const doc = await PDFDocument.create(), pg = doc.addPage([612, 792]), c = doc.context;
    const note = (x: Record<string, unknown>) => c.register(c.obj({ Type: 'Annot', Rect: [10, 10, 90, 40], ...x } as never));
    pg.node.set(PDFName.of('Annots'), c.obj([note({ Subtype: 'Link', A: { S: 'URI' } }), note({ Subtype: 'FileAttachment' }), note({ Subtype: 'Highlight', A: { S: 'JavaScript' } })]));
    pg.node.set(PDFName.of('AA'), c.obj({ O: { S: 'JavaScript' } }));
    const out = await PDFDocument.load(await sentPdf(new Uint8Array(await doc.save()), [], AT)), notes = out.getPage(0).node.lookup(PDFName.of('Annots'), PDFArray);
    assert.equal(out.getPage(0).node.has(PDFName.of('AA')), false);
    assert.equal(notes.size(), 1);
    assert.deepEqual([String(notes.lookup(0, PDFDict).lookup(PDFName.of('Subtype'))), notes.lookup(0, PDFDict).has(PDFName.of('A'))], ['/Highlight', false]);
  });
});

/** A PNG as a canvas writes it, with extra chunks when asked. */
export function png(w: number, h: number, ink: boolean, o: { colour?: number; extra?: boolean; rows?: number } = {}): Buffer {
  const chunk = (kind: string, d: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(d.length); return Buffer.concat([n, Buffer.from(kind, 'latin1'), d, Buffer.alloc(4)]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = o.colour ?? 6;
  const raw = Buffer.alloc((o.rows ?? h) * (1 + w * 4)); if (ink) for (let x = 0; x < 60; x++) raw[1 + x * 4 + 3] = 255;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), ...(o.extra ? [chunk('tEXt', Buffer.from('where\0here'))] : []), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
it('a drawn signature: what a canvas makes, without anything else in the file', () => {
  const clean = drawnSignature(png(300, 100, true, { extra: true }))!;
  assert.ok(clean); assert.equal(Buffer.from(clean).includes('tEXt'), false);
  assert.equal(drawnSignature(png(300, 100, false)), null, 'an empty pad');
  assert.equal(drawnSignature(png(1300, 100, true)), null, 'too wide');
  assert.equal(drawnSignature(png(300, 100, true, { colour: 2 })), null, 'not from a canvas');
  assert.equal(drawnSignature(png(300, 100, true, { rows: 5000 })), null, 'unpacks to more than it says');
  assert.equal(drawnSignature(png(300, 100, true).subarray(0, 80)), null, 'cut short');
  assert.equal(drawnSignature(Buffer.from('not a picture'.repeat(10))), null);
});
it('every email has its words, and refuses to go out without a value', () => {
  for (const code of Object.keys(SIGN_MAILS) as SignMailCode[]) { const w = signMailWords(code, SIGN_MAIL_SAMPLE); assert.ok(w.subject.includes('DOC-1001') && w.paragraphs[0]!.startsWith('Hi Sam,')); assert.doesNotMatch(JSON.stringify(w), /[\u2013\u2014]/); }
  assert.throws(() => signMailWords('document_to_sign', { ...SIGN_MAIL_SAMPLE, url: '' }), /url is missing/);
});

it('the PDF that is sent: a filled-in form field is printed or refused, never dropped; nothing in it runs', async () => {
  const { PDFBool, PDFHexString, PDFString, StandardFonts, decodePDFRawStream, PDFRawStream } = await import('pdf-lib');
  type Form = ReturnType<PDFDocument['getForm']>;
  const N = (s: string) => PDFName.of(s);
  const make = async (fill: (form: Form, pg: ReturnType<PDFDocument['addPage']>, doc: PDFDocument) => void) => {
    const doc = await PDFDocument.create(), pg = doc.addPage([400, 400]), form = doc.getForm();
    await doc.embedFont(StandardFonts.Helvetica);
    // an empty signature field with no picture of its own comes first, and one field that is on no page
    const sig = doc.context.register(doc.context.obj({ FT: 'Sig', T: PDFString.of('empty_sig'), Type: 'Annot', Subtype: 'Widget', Rect: [0, 0, 50, 20], P: pg.ref }));
    form.acroForm.addField(sig); pg.node.addAnnot(sig);
    form.acroForm.addField(doc.context.register(doc.context.obj({ FT: 'Tx', T: PDFString.of('lost'), Type: 'Annot', Subtype: 'Widget', Rect: [0, 0, 50, 20] })));
    fill(form, pg, doc);
    doc.catalog.set(N('Outlines'), doc.context.obj({ Type: 'Outlines', First: { Title: PDFString.of('x'), A: { S: 'JavaScript', JS: PDFString.of('app.alert(1)') } } }));
    return doc.save({ updateFieldAppearances: false });
  };
  const price = (form: Form, pg: ReturnType<PDFDocument['addPage']>, text = 'PRICE500') => { const f = form.createTextField('group.price'); f.setText(text); f.addToPage(pg, { x: 20, y: 200, width: 120, height: 20 }); return f; };
  /** the pictures drawn on the page, unpacked */
  const drawn = async (pdf: Uint8Array) => {
    await openUpload(pdf);
    const out = await PDFDocument.load(await sentPdf(pdf, [], new Date(0)));
    assert.equal(out.catalog.has(N('AcroForm')) || out.catalog.has(N('Outlines')), false);
    const x = out.getPage(0).node.Resources()?.lookup(N('XObject')), all: string[] = [];
    if (x instanceof PDFDict) for (const k of x.keys()) { const s = x.lookup(k); if (s instanceof PDFRawStream) all.push(Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')); }
    return all;
  };
  const says = (all: string[], text: string) => all.some((d) => d.includes(Buffer.from(text).toString('hex').toUpperCase()));
  assert.ok(says(await drawn(await make((form, pg) => { price(form, pg).updateAppearances(form.getDefaultFont()); })), 'PRICE500'), 'the price is on the page');
  assert.ok(says(await drawn(await make((form, pg) => { price(form, pg, '').updateAppearances(form.getDefaultFont()); form.acroForm.dict.set(N('NeedAppearances'), PDFBool.True); form.getTextField('group.price').acroField.dict.set(N('V'), PDFString.of('PRICE500')); })), 'PRICE500'), 'an old blank picture is drawn again');
  assert.ok(says(await drawn(await make((form, pg) => {
    const f = price(form, pg), parent = f.acroField.getParent()!; f.acroField.dict.delete(N('V')); parent.dict.set(N('V'), PDFString.of('PRICE500'));
    for (const w of f.acroField.getWidgets()) w.dict.delete(N('AP'));
  })), 'PRICE500'), 'a value on the parent field');
  const box = (as: string | null, v: string | null) => make((form, pg) => { const b = form.createCheckBox('agree'); b.addToPage(pg, { x: 20, y: 100, width: 20, height: 20 }); b.check(); for (const w of b.acroField.getWidgets()) { if (as) w.dict.set(N('AS'), N(as)); else w.dict.delete(N('AS')); } if (v) b.acroField.dict.set(N('V'), N(v)); else b.acroField.dict.delete(N('V')); });
  const [ticked, off] = [(await drawn(await box('Yes', 'Yes'))).join(), (await drawn(await box('Off', null))).join()];
  assert.notEqual(ticked, off);
  assert.equal((await drawn(await box('Yes', null))).join(), ticked, 'ticked by its look only');
  assert.equal((await drawn(await box(null, 'Yes'))).join(), ticked, 'ticked by its value only');
  assert.ok((await drawn(await box('Off', 'Yes'))).join().includes(ticked), 'the value says ticked');
  await drawn(await make((form, pg) => { const g = form.createRadioGroup('how'); for (const [i, o] of ['cash', 'card'].entries()) g.addOptionToPage(o, pg, { x: 20 + i * 40, y: 60, width: 20, height: 20 }); g.select('card'); const w = g.acroField.getWidgets()[0]!, n = (w.dict.lookup(N('AP')) as PDFDict).lookup(N('N')) as PDFDict; w.dict.delete(N('AS')); n.delete(N('Off')); }));
  // a signature by a program that shows nothing on the page
  await drawn(await make((form, pg, doc) => { const s = doc.context.register(doc.context.obj({ FT: 'Sig', T: PDFString.of('Signature1'), V: { Type: 'Sig' }, Type: 'Annot', Subtype: 'Widget', Rect: [0, 0, 0, 0], P: pg.ref })); form.acroForm.addField(s); pg.node.addAnnot(s); }));
  const bad = await make((form, pg) => { const f = price(form, pg); f.acroField.dict.set(N('V'), PDFHexString.fromText('\u0141\u00f3d\u017a')); for (const w of f.acroField.getWidgets()) w.dict.delete(N('AP')); });
  await assert.rejects(openUpload(bad), /"group.price" is filled in, but it cannot be printed/);
});
