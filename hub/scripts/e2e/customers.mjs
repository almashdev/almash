// The customer login in a real browser, on a phone and a desktop: from a brand to the hub, the emailed code (wrong, then
// right), the first share, back to the brand with a code, the customer's own page, sign out, and a script that is refused.
// Start the rig with any AWS_SES_* values set (nothing is sent: AWS_SES_REGION=test-1 has no host), so the form is open.
import { BASE, WIDTHS, chromium, control, inspect, sql } from './lib.mjs';

let bad = 0, checks = 0;
const check = (name, ok, more = '') => { checks++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`); };
const one = async (q) => { const r = await sql(q); return (Array.isArray(r) ? r : r.rows ?? [])[0]?.v; };
const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const browser = await chromium.launch();
const biz = await one(`select slug as v from hub.business where status <> 'paused' and slug <> 'almash' order by sort, slug limit 1`);
await sql(`update hub.business set customer_login = true where slug = '${biz}'`);
const back = new URL(await one(`select customer_redirect as v from hub.business where slug = '${biz}'`));
const start = `/id/authorize?biz=${biz}&state=${'s'.repeat(24)}&nonce=${'n'.repeat(24)}`;

for (const width of [375, 1440]) {
  await control('/reset-limits');
  const ctx = await browser.newContext({ baseURL: BASE, viewport: WIDTHS[width], userAgent: UA, locale: 'en-CA', isMobile: width === 375, hasTouch: width === 375 });
  const p = await ctx.newPage(); p.setDefaultTimeout(12_000); const email = `shopper${width}-${Date.now()}@example.test`;
  let landed = null; p.on('request', (r) => { const u = new URL(r.url()); if (u.host === back.host && u.pathname === back.pathname) landed = u; });   // the brand itself is not there: its address is what counts
  const look = async (what) => { const odd = await inspect(p, width); check(`${width}: ${what} reads well`, !odd.length, odd.join('; ')); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${width}-${what.replace(/\W+/g, '-')}.png`, fullPage: true }); };
  await p.goto(start); await p.locator('#email').waitFor(); await look('the email step');
  await p.fill('#email', 'not an address'); await p.getByRole('button', { name: 'Email me a code' }).click(); await p.locator('#email-err').waitFor(); check(`${width}: a bad address is said in words`, true);
  await p.fill('#email', email); await p.getByRole('button', { name: 'Email me a code' }).click(); await p.locator('#code').waitFor(); await look('the code step');
  const code = await until(() => one(`select substring(subject from '^[0-9]{8}') as v from hub.email_outbox where to_email = '${email}' and category = 'customer' order by created_at desc limit 1`));
  check(`${width}: the email carries an 8 digit code`, /^\d{8}$/.test(code ?? ''));
  await p.fill('#code', '1234567'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.locator('#code-err').waitFor(); check(`${width}: 7 digits are not enough`, /8 digits/.test(await p.locator('#code-err').innerText()));
  await p.fill('#code', code === '00000000' ? '00000001' : '00000000'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByText('4 tries left').waitFor(); check(`${width}: a wrong code says how many tries are left`, true);
  await p.fill('#code', code); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('button', { name: /^Continue to / }).waitFor(); await look('the first share');
  await p.getByRole('button', { name: /^Continue to / }).click(); await until(() => landed); check(`${width}: back at the brand with a code and its own state`, landed?.searchParams.get('state') === 's'.repeat(24) && (landed?.searchParams.get('code') ?? '').length > 20);
  landed = null; await p.goto(start).catch(() => {}); await until(() => landed); check(`${width}: the second time goes straight through`, !!landed?.searchParams.get('code'));
  await p.waitForTimeout(1500); await p.goto('/id'); await p.getByText(email).first().waitFor(); await look('the own page');
  await p.getByRole('button', { name: /this browser/ }).click(); await p.waitForURL(/sign-in/); await p.locator('#email').waitFor(); check(`${width}: signed out`, true);
  await ctx.close();
}
const robot = await browser.newContext({ baseURL: BASE, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0.0.0 Safari/537.36' }); const r = await robot.newPage(); r.setDefaultTimeout(12_000);
await r.goto('/id/sign-in'); await r.fill('#email', 'robot@example.test'); await r.getByRole('button', { name: 'Email me a code' }).click(); await r.locator('#email-err').waitFor();
check('a script gets no code', /could not check your browser/.test(await r.locator('#email-err').innerText()) && !(await one(`select count(*)::int as v from hub.email_outbox where to_email = 'robot@example.test'`)));
await browser.close(); console.log(`${checks} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
