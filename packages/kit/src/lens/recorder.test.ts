import { mock, test } from 'node:test';
import assert from 'node:assert/strict';

// The recorder in a bare page: only the browser parts it touches, enough to see what it sends.
type L = (e: unknown) => void;
const on = (m: Map<string, L[]>) => (k: string, f: L) => { m.set(k, [...(m.get(k) ?? []), f]); };
const fire = (m: Map<string, L[]>, k: string, e: unknown = {}) => { for (const f of m.get(k) ?? []) f(e); };
const win = new Map<string, L[]>(), doc = new Map<string, L[]>();
const sent: Array<Record<string, unknown>> = [];
const g = globalThis as Record<string, unknown>;
let watching = false;
const store = new Map<string, string>();
Object.assign(g, {
  window: g, addEventListener: on(win), innerWidth: 1280, innerHeight: 800, scrollX: 0, scrollY: 0,
  location: { pathname: '/pricing', origin: 'https://site.example.test', search: '' },
  history: { pushState() {}, replaceState() {} },
  sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  document: { addEventListener: on(doc), visibilityState: 'visible', referrer: '', documentElement: { scrollHeight: 2000, clientWidth: 1280 }, body: { scrollHeight: 2000 } },
  MutationObserver: class { observe() {} },
  getComputedStyle: () => ({ cursor: 'auto' }),
  getSelection: () => '',
  fetch: async (_u: string, i: { body: string }) => { sent.push(JSON.parse(i.body)); return new Response(JSON.stringify({ on: true, rec: false, want: false, watch: watching }), { status: 200 }); }
});
const el = { closest: () => null, getAttribute: () => null, tagName: 'DIV', className: 'card' };
const click = (x: number) => fire(doc, 'click', { target: el, pageX: x, pageY: 10, clientX: x, clientY: 10 });
const settle = () => new Promise((r) => setImmediate(r));

test('the recorder stops at once when the visitor takes the yes back', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { startLens } = await import('./recorder.ts');
  let consent = true;
  startLens({ consent: () => consent });
  await settle();
  const start = sent.find((b) => b.start)!;
  assert.ok(start, 'the page start is sent');
  click(100);
  consent = false;
  fire(win, 'almash:consent');
  click(200);
  mock.timers.tick(10_000);
  fire(win, 'pagehide');
  await settle();
  assert.equal(sent.length, 1, 'no click, flush or closing batch after the yes was taken back');
  // a yes again starts a fresh view: nothing recorded in between is sent
  consent = true;
  fire(win, 'almash:consent');
  await settle();
  const again = sent[1]!;
  assert.equal(again.start, true);
  assert.notEqual(again.pv, start.pv);
  mock.timers.tick(10_000);
  await settle();
  assert.ok(sent.slice(2).every((b) => (b.clicks as unknown[]).length === 0), 'the clicks made while withdrawn are gone');
  mock.timers.reset();
});

test('someone who starts watching always gets a picture, even when the page has not changed since the last one', async () => {
  const page = { querySelectorAll: () => [], querySelector: () => null, outerHTML: '<html><body>Pricing</body></html>' };
  const d = (g.document as Record<string, unknown>);
  Object.assign(d, { querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => null }) });
  Object.assign(d.documentElement as object, { getElementsByTagName: () => [], cloneNode: () => page });
  g.NodeFilter = { SHOW_TEXT: 4 };
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.now() });
  sent.length = 0;
  const { startLens } = await import(`./recorder.ts?watch`);
  const wait = async () => { for (let i = 0; i < 40; i++) await settle(); };
  // the copy is packed on another thread: wait for it, however long that takes
  const pictureComes = async () => { for (let i = 0; i < 50_000 && !sent.some((b) => b.live && b.z); i++) await settle(); return sent.some((b) => b.live && b.z); };
  const step = async (n: number) => { for (let i = 0; i < n; i++) { mock.timers.tick(1000); await wait(); } };
  startLens({ consent: () => true });
  await wait();
  watching = true; await step(20);
  assert.ok(await pictureComes(), 'the first watch has a picture');
  assert.ok(sent.some((b) => b.live && !b.z), 'an unchanged page is not sent again to the same watcher');
  watching = false; await step(20);
  sent.length = 0;
  watching = true; await step(20);
  assert.ok(await pictureComes(), 'the second watch has a picture too');
  mock.timers.reset();
});
