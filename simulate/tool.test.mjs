// The simulation finds planted faults and says nothing about what works. Needs Playwright (any version) on the machine.
//   node --test simulate/tool.test.mjs
import assert from 'node:assert/strict'; import { execSync } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { createServer } from 'node:http'; import { createRequire } from 'node:module'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import test from 'node:test';
import { everyone } from './people.mjs';
import { kind, simulate } from './tool.mjs';
const from = createRequire(import.meta.url); const { chromium } = from(from.resolve('playwright', { paths: [process.env.SIM_MODULES ?? process.cwd(), process.cwd(), execSync('npm root -g').toString().trim()] }));
const html = (b) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sample page</title><style>body{font:18px sans-serif;margin:0}button,input,select{font-size:18px;min-height:44px}main{padding:16px}</style></head><body><main><h1>Sample page with enough words to be read by a person</h1>${b}</main></body></html>`;
const PAGES = {
  '/': html(`<p>Two doors.</p><p><a href="/good">Good page</a></p><p><a href="/bad">Bad page</a></p><p style="height:1400px"></p><p>The end</p>`),
  '/late': html('<p>A quote that was sent a moment ago.</p>'),
  '/good': html(`<button onclick="this.textContent='Saved'">Save</button> <button onclick="d.showModal()">Open window</button>
    <dialog id="d"><p>A window</p><button onclick="this.nextElementSibling.textContent='Yes it did'">Inner works</button><span></span><button onclick="d.close()">Close</button></dialog>
    <form onsubmit="event.preventDefault();o.textContent='Thank you, '+this.elements[0].value"><label>Email <input name="email" type="email" required></label><button type="submit">Send</button></form><p id="o"></p>
    <label><input type="checkbox" onchange="o.textContent='box'"> A choice</label><select aria-label="Size"><option>Small</option><option>Large</option></select>`),
  '/bad': html(`<nav style="position:relative;height:40px"><span class="mo-tab-ind" style="position:absolute;left:60px;width:80px;height:30px;background:#ccc"></span><a href="/bad" aria-current="page" style="position:absolute;left:0">Chosen tab</a></nav><button>Dead button</button> <button onclick="w.showModal()">Window with faults</button><dialog id="w"><p>Inside</p><button>Dead inside</button><button onclick="w.close()">Close</button></dialog>
    <form onsubmit="event.preventDefault();if(this.elements[0].value)fetch('/fail',{method:'POST'})"><label>Name <input name="name" required></label><button type="submit">Order</button></form>
    <div class="stuck row" style="width:200px;overflow-x:auto;touch-action:none;white-space:nowrap">A long row of words that is much wider than its own frame and goes on</div><button style="outline:none" onclick="this.textContent='No ring, pressed'">No ring</button><label>Small box <input style="font-size:12px"></label> <a href="/missing">Lost page</a> <button onclick="throw new Error('planted')">Throws</button>
    <div style="position:relative;height:60px"><button onclick="this.textContent='x'">Under</button><div style="position:absolute;inset:0;background:#fff">A sheet of paper</div></div>
    <div style="width:300px;overflow-x:auto"><table style="width:1200px"><tbody><tr><td>A row</td><td style="text-align:right"><button onclick="this.textContent='Row changed'">Edit row</button></td></tr></tbody></table></div>`)
};
test('planted faults are found, and a good page has none', async () => {
  const srv = createServer((q, r) => { const b = PAGES[q.url]; r.writeHead(b ? 200 : q.url === '/fail' ? 500 : q.url === '/favicon.ico' ? 204 : 404, { 'content-type': 'text/html' }); r.end(b ?? ''); }).listen(0); const site = `http://127.0.0.1:${srv.address().port}`; const browser = await chromium.launch();
  const t = await simulate({ browser, site, name: 'self', out: mkdtempSync(join(tmpdir(), 'sim-')), sizes: ['phone', 'computer'], routes: ['/good', '/never', '/late', '/bad', '/'], more: [{ p: '/gone', from: 'sent: app.outbox' }], again: () => [{ p: '/late', from: 'sent: app.outbox' }], pictures: true, minutes: 3, log: () => {} }); await browser.close(); srv.close();
  const has = (k, at, page = '/bad') => assert.ok(t.faults.some((f) => f.page === page && f.k.includes(k) && f.at.includes(at)), `${k} at ${at}: ${JSON.stringify(t.faults, null, 1)}`);
  has('nothing happens', 'Dead button'); has('nothing happens', 'Window with faults > Dead inside'); has('server answers with an error', 'Order (filled in)'); has('script error', 'Throws'); has('covered by another part', 'Under'); has('an iPhone zooms in', 'Small box'); has('dead link', 'Lost page');
  assert.deepEqual(t.faults.filter((f) => f.page !== '/bad'), []); assert.equal(t.pages, 8); /* /late is only in a message the presses sent */
  has('marker stands beside', '');   has('does not move under a finger', 'stuck row'); has('a double press sends it twice', 'Order (filled in)'); has('the Tab key does not show', 'No ring'); assert.ok(t.faults.some((f) => f.k === 'a table hides its buttons at the right' && f.t === 'Edit row'));
});
test('a page that stops answering is a fault, and the walk goes on', async () => {
  const pages = { '/': html('<p>A list of two pages, in the order they are opened.</p><p><a href="/stuck">The page that freezes</a></p><p><a href="/after">The page after it</a></p>'), '/stuck': html('<p>A page that freezes.</p><button onclick="for(;;);">Freeze</button>'), '/after': html(`<p>This page comes after the one that froze, and works.</p><button onclick="this.textContent='Saved'">Save</button>`) };
  const srv = createServer((q, r) => { const b = pages[q.url]; r.writeHead(b ? 200 : q.url === '/favicon.ico' ? 204 : 404, { 'content-type': 'text/html' }); r.end(b ?? ''); }).listen(0); const site = `http://127.0.0.1:${srv.address().port}`; const browser = await chromium.launch();
  const t = await simulate({ browser, site, name: 'stall', out: mkdtempSync(join(tmpdir(), 'sim-')), sizes: ['phone'], stall: 9000, log: () => {} }); await browser.close(); srv.close();
  assert.deepEqual(t.faults.map((f) => [f.k, f.page, f.at]), [['the page stopped answering', '/stuck', 'Freeze']]); assert.equal(t.pages, 3); assert.ok(t.presses >= 1, 'the page after it was pressed');
});
test('the plan asks for every person, longer only where a part needs it, and a person it does not name stops the build', async () => {
  const plan = (env) => JSON.parse(execSync(`node ${new URL('plan.mjs', import.meta.url).pathname}`, { env: { PATH: process.env.PATH, EVENT: 'schedule', ...env } }).toString().slice(5));
  const night = plan({}); const of = (b, p) => night.find((j) => j.build === b && j.part === p);
  assert.deepEqual([of('ajar', 'admin').minutes, of('cleanguys', 'admin').minutes, plan({ EVENT: 'push', MESSAGE: '[sim: cleanguys/admin] [minutes: 2]' })[0].minutes], [8, 50, 2]);
  assert.deepEqual(plan({ ONLY: 'piggybank/staff' }).map((j) => j.people), ['support', 'growth']);
  process.env.SIM_PLAN = of('ajar', 'admin').plan; await assert.rejects(everyone({ renter: {}, ghost: {} }, { name: 'ajar' }), /never walked: ghost$/); delete process.env.SIM_PLAN;
});
test('ids and numbers are left out of a page type', () => { assert.equal(kind('/staff/orders/B-1042?tab=notes&x=1'), '/staff/orders/x?notes'); });
