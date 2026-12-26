// Opens the owner's pages while the businesses fail (REQ-116): one down, slow (10 s), answering 500, answering nonsense, then
// all of them empty and all of them with 500 rows. Start rig.mjs first.
//   node --experimental-strip-types scripts/e2e/modes.mjs [down,slow,error,bad,empty,many]
// Fails on: a page that errors, keeps loading, takes over 10 seconds, or has a problem of its own.
import { chromium, control, inspect, signIn, watch } from './lib.mjs';

const browser = await chromium.launch(); const { page } = await signIn(browser, 'owner'); const eyes = watch(page); let bad = 0, opened = 0;
const PAGES = ['/today', '/inbox', '/inbox?tab=work', '/waiting', '/todos', '/leads', '/orders', '/visitors', '/people?q=avery', '/admin', '/admin/zillions', '/admin/zillions/staff_read/work_board', '/businesses', '/cards', '/money', '/week', '/alerts', '/activity', '/reports'];
for (const mode of (process.argv[2] ?? 'down,slow,error,bad,empty,many').split(',')) {
  await control(`/mode?biz=${mode === 'many' || mode === 'empty' ? '*' : 'zillions'}&to=${mode}`);
  await control('/sql', `update hub.sync_state set last_ok_at = now() - interval '1 hour'`);
  await new Promise((r) => setTimeout(r, mode === 'slow' ? 45_000 : 36_000));   // the feed has tried again
  for (const p of PAGES) {
    const t = Date.now(); const r = await page.goto(p); opened++;
    const done = await page.waitForFunction(() => !document.querySelector('main [aria-busy=true]'), null, { timeout: 10_000 }).then(() => true, () => false);
    const odd = [...(r.status() === 200 ? [] : [`status ${r.status()}`]), ...(done && Date.now() - t < 10_000 ? [] : ['over 10 seconds']), ...eyes.take(), ...(await inspect(page, 1440))];
    if (odd.length) { bad++; console.log(`${mode} ${p}: ${odd.join('; ').slice(0, 300)}`); }
  }
}
await control('/mode?biz=*&to=ok'); await browser.close();
console.log(`${opened} pages opened, ${bad} with a problem`); process.exit(bad ? 1 : 0);
