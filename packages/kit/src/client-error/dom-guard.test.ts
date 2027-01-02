// REQ-154: a page that differs from what the server sent (React #418) is filed as foreign only when another script is the whole cause.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BY_OTHERS, clientErrorKind, DOM_GUARD_SCRIPT } from './index.ts';

type N = { nodeType: number; nodeName: string; nodeValue: string | null; childNodes: N[]; parentNode: N | null; id?: string; getAttribute?(n: string): string | null };
const el = (tag: string, cls: string, ...kids: Array<N | string>): N => {
  const n: N = { nodeType: 1, nodeName: tag.toUpperCase(), nodeValue: null, childNodes: [], parentNode: null, getAttribute: (k) => (k === 'class' ? cls : null) };
  n.childNodes = kids.map((k) => (typeof k === 'string' ? text(k) : k));
  for (const k of n.childNodes) k.parentNode = n;
  return n;
};
const text = (v: string): N => ({ nodeType: 3, nodeName: '#text', nodeValue: v, childNodes: [], parentNode: null });
const mark = (v = '$'): N => ({ nodeType: 8, nodeName: '#comment', nodeValue: v, childNodes: [], parentNode: null });
type Rec = { target: N; addedNodes: N[]; removedNodes: N[]; previousSibling: N | null; nextSibling: N | null };
const RAW = 'Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the full message';
const origin = 'https://shop.example.test', stack = `Error: ${RAW}\n    at x (${origin}/_next/static/chunks/a.js:1:2)`;

/** A page with the script in it: what the browser read or another script put in (`put`), then React's error over what it drew again. */
function page(body: N, streams = false) {
  let look: (r: Rec[]) => void = () => {}, moved: Rec[] = [];
  const on: Array<(e: unknown) => void> = [];
  const w = { document: { body }, WeakSet, WeakMap, setTimeout() {}, ...(streams ? { $RC() {} } : {}),
    addEventListener(k: string, f: (e: unknown) => void) { if (k === 'error') on.push(f); },
    MutationObserver: class { constructor(f: typeof look) { look = f; } observe() {} disconnect() {} takeRecords() { const r = moved; moved = []; return r; } } };
  new Function('window', DOM_GUARD_SCRIPT)(w);
  new Function('window', DOM_GUARD_SCRIPT)(w); // a second run adds nothing
  assert.equal(on.length, 1);
  return {
    put(node: N, previousSibling: N | null, nextSibling: N | null = null, target = node.parentNode ?? body) { look([{ target, addedNodes: [node], removedNodes: [], previousSibling, nextSibling }]); },
    /** what a listener of the brand then reads, in the event and in the error */
    fails(was: N[], now: N[], target = body, message = RAW) {
      moved = [...was.map((n) => ({ target, removedNodes: [n], addedNodes: [] as N[], previousSibling: null, nextSibling: null })), ...now.map((n) => ({ target, removedNodes: [] as N[], addedNodes: [n], previousSibling: null, nextSibling: null }))];
      const error = new Error(message), e = { error, message: `Uncaught Error: ${message}` };
      on[0]!(e);
      if (/#418/.test(message)) assert.equal(e.message, error.message);
      return { said: e.message, kind: clientErrorKind({ message: e.message, stack, origin }) };
    },
  };
}
const main = (t: string, ...more: N[]) => el('main', 'shell', el('p', 'due', t), ...more, mark());

test('an element an extension put in the page is the whole cause: foreign', () => {
  const body = el('body', ''), p = page(body), ext = el('div', 'ext-root', el('p', '', 'Hi'));
  ext.parentNode = body;
  const top = el('div', 'bar'); p.put(top, null); p.put(ext, null, top);
  const r = p.fails([ext, main('x')], [main('x')]);
  assert.equal(r.said, `${BY_OTHERS}Minified React error #418 at body: only on the server div[ext-root]`);
  assert.equal(r.kind, 'foreign');
});
test('a div before a header is walked past by React, so it is not the cause: a crash of ours stays one', () => {
  const body = el('body', ''), p = page(body), head = el('header', ''), ext = [el('div', 'one'), el('div', 'two')];
  for (const n of [head, ...ext]) n.parentNode = body;
  p.put(head, null); p.put(ext[0]!, null, head); p.put(ext[1]!, null, ext[0]!); // the second stands before the first, not before a div of ours
  // the server had a <Suspense> the browser has not: only React's comments differ, which a comparison cannot show
  assert.equal(p.fails([ext[1]!, ext[0]!, head, mark(), main('x'), mark('/$')], [el('header', ''), main('x')]).kind, 'crash');
});
test('a bare text in <body> is not taken for the cause either', () => {
  const body = el('body', ''), p = page(body), head = el('header', ''), t = text('x'); head.parentNode = body; t.parentNode = body;
  p.put(head, null); p.put(t, null, head);
  assert.equal(p.fails([t, head, mark(), main('x'), mark('/$')], [el('header', ''), main('x')]).kind, 'crash');
});
test('the same inside an element of ours', () => {
  const body = el('body', ''), p = page(body), bar = el('div', 'bar'), m = main('x', bar); m.parentNode = body;
  p.put(m, null); p.put(m.childNodes[0]!, null); p.put(el('footer', ''), m); p.put(bar, m.childNodes[0]!);
  assert.equal(p.fails([m], [main('x')]).kind, 'foreign');
});
test('two parts drawn again in one go are two errors, and both are foreign', () => {
  const body = el('body', ''), p = page(body), shell = el('main', 'shell'), bars = [el('div', ''), el('div', '')], part = (b?: N) => el('section', 'part', ...(b ? [b] : []), el('p', '', 'x'));
  const was = bars.map((b) => part(b)); shell.parentNode = body;
  for (const s of was) { s.parentNode = shell; p.put(s.childNodes[0]!, null, s.childNodes[1]!); }
  assert.equal(p.fails([mark(), was[0]!, mark('/$'), mark(), was[1]!, mark('/$')], [part(), part()], shell).kind, 'foreign');
  assert.equal(p.fails([], []).kind, 'foreign');
});
test('a page whose comments were taken out too, and a hidden element drawn again, are no difference of ours; a hidden one that is gone is', () => {
  const body = el('body', ''), shell = el('main', 'shell'), p = page(body), ext = el('div', 'x'), part = (...n: N[]) => el('section', '', ...n, el('p', '', 'x')); ext.parentNode = shell;
  p.put(ext, null, el('p', ''));
  assert.equal(p.fails([part(ext), el('script', '')], [part(), el('script', '')], shell).kind, 'foreign');
  assert.equal(p.fails([part(ext), el('style', '')], [part()], shell).kind, 'crash');
});
test('a difference of ours stays a crash, with or without another script on the page', () => {
  const mine = (was: (ext: N) => N[], now: N[]) => {
    const body = el('body', ''), p = page(body), ext = el('div', 'ext-root'); ext.parentNode = body;
    p.put(ext, null, el('div', 'bar'));
    return p.fails(was(ext), now);
  };
  const ours = mine((x) => [x, main('Sam Example, 2:05\u202fp.m.')], [main('Sam Example, 14:05')]);
  assert.equal(ours.kind, 'crash');
  assert.ok(!ours.said.includes('Sam'));
  assert.equal(mine((x) => [x, main('x')], [el('div', 'ours'), main('x')]).kind, 'crash', 'a part only the browser drew');
  assert.equal(mine((x) => [x, el('aside', ''), main('x')], [main('x')]).kind, 'crash', 'a part only the server drew');
  assert.match(mine((x) => [x, main('x')], [main('y 2')]).said, /p\[due\]: server "a", browser "a 9"/, 'ours is named, not theirs');
  assert.equal(mine((x) => [x, text('Mon'), main('x')], [text('Tue'), main('x')]).kind, 'crash', 'a text directly in the part');
  assert.equal(mine(() => [main('x')], [main('x')]).kind, 'crash', 'what they put in was not in the part drawn again');
  assert.equal(mine((x) => [x], []).kind, 'foreign');
  assert.equal(page(el('body', '')).fails([main('x')], [main('y z')]).kind, 'crash', 'nobody else touched the page');
});
test('the report says where, in tags, classes and shapes: no text, no id', () => {
  const body = el('body', ''), said = (a: N, b: N) => page(body).fails([a], [b]).said.replace('Minified React error #418 at ', '');
  const row = (t: string, ...more: N[]) => { const n = el('section', 'row wide', el('p', '', 'same'), el('p', 'due', t), ...more); n.id = 'team-person@example.test'; return n; };
  assert.equal(said(row('Sam Example, 2:05\u202fp.m.'), row('Sam Example, 14:05')), 'section[row] > p[due]: server "A A, 9:99\\u202fa.a.", browser "A A, 99:99"');
  assert.equal(said(row('x'), row('x', el('ul', 'late'))), 'section[row]: only in the browser ul[late]');
  assert.equal(said(row('x', el('form', '')), row('x', el('div', ''))), 'section[row]: server form, browser div');
  const bare = () => el('main', '', el('p', '', 'x'));
  assert.equal(page(body).fails([bare()], [bare()]).said, "Minified React error #418 at nothing that shows: the page had lost React's comments");
  assert.equal(page(body).fails([el('link', '')], [], el('div', '')).said, 'Minified React error #418 at div: only on the server link (unseen)');
  assert.equal(page(body).fails([el('link', '')], []).said, RAW);
});
test('our own HTML and the parts React streams are not taken for another script', () => {
  const body = el('body', ''), p = page(body, true), m = main('x'); m.parentNode = body;
  const part = el('section', ''); part.parentNode = m; m.childNodes.push(part);
  p.put(m, null); p.put(m.childNodes[0]!, null); p.put(el('footer', ''), m);
  p.put(part, null, mark('/$'));
  assert.equal(p.fails([m], [main('x')]).kind, 'crash');
});
test('any other error passes as it is', () => {
  assert.equal(page(el('body', '')).fails([], [], undefined, 'x is not a function').said, 'Uncaught Error: x is not a function');
});
test('the kind is read from the words React and the script wrote, never from a name on the page', () => {
  assert.equal(clientErrorKind({ message: `${BY_OTHERS}x is not a function`, stack, origin }), 'crash');
  assert.equal(clientErrorKind({ message: 'Minified React error #418 at div[cancelled]: only on the server p', stack, origin }), 'crash');
  assert.equal(clientErrorKind({ message: `${BY_OTHERS}Minified React error #4180`, stack, origin }), 'crash');
  assert.equal(clientErrorKind({ message: 'Uncaught Error: Minified React error #418; visit https://react.dev/errors/418', stack, origin }), 'crash');
});
