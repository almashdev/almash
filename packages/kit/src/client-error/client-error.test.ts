import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientErrorKind, DOM_GUARD_SCRIPT } from './index.ts';

const origin = 'https://shop.example.test';
test('each report gets its kind; only a crash of the site\'s own code is a crash', () => {
  assert.equal(clientErrorKind({ message: 'TypeError: Failed to fetch' }), 'network');
  assert.equal(clientErrorKind({ message: 'Transition was aborted because of invalid state' }), 'transition');
  assert.equal(clientErrorKind({ message: 'ChunkLoadError: Loading chunk 12 failed.' }), 'stale_build');
  assert.equal(clientErrorKind({ message: "NotFoundError: Failed to execute 'removeChild' on 'Node'" }), 'translation');
  assert.equal(clientErrorKind({ message: 'The object can not be found here.' }), 'translation');
  assert.equal(clientErrorKind({ message: 'Script error.' }), 'foreign');
  assert.equal(clientErrorKind({ message: 'x is undefined', filename: 'chrome-extension://abc/x.js' }), 'foreign');
  assert.equal(clientErrorKind({ message: 'Maximum call stack size exceeded', stack: 'at f (https://other.example.test/a.js:1:2)', origin }), 'foreign');
  assert.equal(clientErrorKind({ message: 'Maximum call stack size exceeded', stack: `at f (${origin}/_next/static/a.js:1:2)`, origin }), 'crash');
  assert.equal(clientErrorKind({ message: "Cannot read properties of undefined (reading 'id')", stack: `at g (${origin}/_next/static/b.js:3:4)`, origin }), 'crash');
});

test('REQ-112: a card form that failed always counts; an app error is judged by its message, not its stack', () => {
  assert.equal(clientErrorKind({ message: 'card form: did not load: Failed to fetch', origin }), 'crash');
  assert.equal(clientErrorKind({ message: 'App 1.0.3 android: x is not a function', stack: 'at f (address at index.android.bundle:1:2)', origin }), 'crash');
  assert.equal(clientErrorKind({ message: 'App 1.0.3 ios: Failed to fetch', origin }), 'network');
});

test('the DOM guard forgives a node that moved, once installed', () => {
  class Node { parentNode: Node | null = null; kids: Node[] = [];
    removeChild(c: Node) { if (c.parentNode !== this) throw new Error('NotFoundError'); this.kids = this.kids.filter((k) => k !== c); c.parentNode = null; return c; }
    insertBefore(n: Node, r: Node | null) { if (r && r.parentNode !== this) throw new Error('NotFoundError'); n.parentNode = this; if (!r) this.kids.push(n); else this.kids.splice(this.kids.indexOf(r), 0, n); return n; } }
  const w: Record<string, unknown> = { Node };
  new Function('window', DOM_GUARD_SCRIPT)(w);
  const a = new Node(), b = new Node(), stray = new Node();
  a.removeChild(stray); a.insertBefore(b, stray);
  assert.equal(a.kids[0], b); assert.equal((w.__almashDomGuard as { rescued: number }).rescued, 2);
  new Function('window', DOM_GUARD_SCRIPT)(w); assert.equal((w.__almashDomGuard as { rescued: number }).rescued, 2);
});

test('a thrown value that is no Error says what it is, and a crash names the part that failed (REQ-112)', async () => {
  const { describeThrown, withPart, clientErrorKind } = await import('./index.ts');
  class Event { type = 'error'; target = { tagName: 'SCRIPT', src: 'https://example.test/sdk.js?key=1' }; }
  assert.equal(describeThrown(new Event()), 'Non-error thrown: Event type=error target=script https://example.test/sdk.js');
  assert.equal(describeThrown({ code: 4, status: 'failed' }), 'Non-error thrown: Object code=4 status=failed');
  assert.equal(describeThrown({ a: 1, b: 2 }), 'Non-error thrown: Object keys=a,b');
  assert.equal(describeThrown(undefined), 'Non-error thrown: undefined');
  assert.equal(describeThrown(new TypeError('x is null')), 'x is null');
  const o = 'https://site.test', stack = `TypeError: x\n    at t (https://cdn.example.test/a.js:1:2)\n    at n (${o}/_next/static/chunks/app/staff/page-1a.js?dpl=9:1:234)\n    at ${o}/_next/x.js:1:1`;
  const m = withPart('x is null', stack, o);
  assert.equal(m, 'x is null at /_next/static/chunks/app/staff/page-1a.js:1:234');
  assert.equal(clientErrorKind({ message: m, stack, origin: o }), 'crash');
  assert.equal(withPart('x is null', 'TypeError\n at https://cdn.example.test/a.js:1:2', o), 'x is null');
  assert.equal(withPart('x is null', null, o), 'x is null');
  assert.ok(withPart('y'.repeat(900), stack, o).length <= 500);
});
