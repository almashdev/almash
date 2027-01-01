// Small helpers the builds share: signing made-up people in with the links the test copy "emailed".
export const STAFF = '^/(staff|admin)(/|$)';
/** An investor: made in the database, then signed in with the link of the investor page (the same page in every build). */
export const investor = (sql, { table = 'app.investor', outbox = 'app.notification_outbox', email = 'ivy.investor@example.test' } = {}) => async (page) => {
  if (sql(`select count(*) from ${table} where email = '${email}'`) === '0') sql(`insert into ${table} (name, email) values ('Ivy Investor', '${email}')`);
  await page.goto('/investor/sign-in'); await page.locator('main input[type=email], form input[type=email]').first().fill(email); await page.locator('main form button, form button[type=submit]').first().click(); await page.waitForTimeout(1500);
  const row = sql(`select row_to_json(o)::text from ${outbox} o where to_address = '${email}' order by created_at desc limit 1`); const link = /\/investor\/in\/[A-Za-z0-9_-]{20,}/.exec(row)?.[0]; if (!link) throw new Error('no sign-in link for the investor');
  await page.goto(link); const go = page.locator('main form button, form button[type=submit]').first(); if (/\/investor\/in\//.test(page.url()) && await go.isVisible().catch(() => false)) { await go.click(); await page.waitForURL((u) => !u.pathname.startsWith('/investor/in/')); }
};
/** Cookies written as "name=value". */
export const withCookies = (site, list) => async (_page, ctx) => { await ctx.addCookies(list.map((c) => { const i = c.indexOf('='); const name = c.slice(0, i); const lock = name.startsWith('__'); return { name, value: c.slice(i + 1), url: lock ? site.replace('http:', 'https:') : site, secure: lock, httpOnly: true, sameSite: 'Lax' }; })); };
/** Keeps the people whose name the run asked for (SIM_WHO, a pattern) and simulates each; one that stops does not stop the rest. */
export async function everyone(people, { browser, site, name, simulate }) {
  const who = new RegExp(`^(${process.env.SIM_WHO || '.*'})$`);
  for (const [w, o] of Object.entries(people)) if (who.test(w)) await simulate({ browser, site, name, who: w, ...o }).catch((e) => console.log(`${name} ${w}: ${e.message}`));
}
