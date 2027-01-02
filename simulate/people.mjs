import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { addresses, routes } from './routes.mjs';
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
/** The addresses written in messages since the run began, outside the portals. */
export const guests = (now, was) => now.filter((x) => x.from.startsWith('sent:') && !was.has(x.p) && !/^\/(staff|admin|account|host|list|investor|owner|shop|subcontractor|business|sso|hiring)(\/|$)/.test(x.p) && /\d|[A-Za-z0-9_-]{16,}/.test(x.p));
/** Did this run ask for this person (SIM_WHO)? What only one person needs is made only then. */
export const asked = (w) => new RegExp(`^(${process.env.SIM_WHO || '.*'})$`).test(w);
/** Simulates the people whose name the run asked for (SIM_WHO, a pattern), on a phone and a computer, `together` at a time. One that stops does not stop the rest. */
export async function everyone(people, { browser, site, name, simulate, together = 3 }) {
  // a person the plan does not name would never be walked, and nobody would see it (SIM_PLAN: every person the plan asks of this build)
  const lost = process.env.SIM_PLAN ? Object.keys(people).filter((w) => !new RegExp(`^(${process.env.SIM_PLAN})$`).test(w)) : []; if (lost.length) throw new Error(`${name}: not in simulate/plan.mjs, so never walked: ${lost.join(', ')}`);
  const sizes = (process.env.SIM_SIZES ?? 'phone,computer').split(',');
  const todo = Object.entries(people).filter(([w]) => asked(w)).flatMap(([w, o]) => sizes.map((s) => ({ w, o, s })));
  // every page type of the build and what its emails and alerts link to (SIM_APP: its src/app folder, SIM_PG: its Postgres). SIM_PRESSED: a file with page types whose buttons were pressed in an earlier run ([name]: [types]); they are opened, looked at and swiped
  const app = process.env.SIM_APP; const list = app && existsSync(app) ? routes(app.replace(/\/$/, '')) : []; const again = () => { try { return list.length ? addresses(process.env.SIM_PG ?? process.env.PG ?? '', list) : []; } catch (e) { console.log(`no addresses: ${e.message}`); return []; } }; const more = again();
  const had = process.env.SIM_PRESSED && existsSync(process.env.SIM_PRESSED) ? JSON.parse(readFileSync(process.env.SIM_PRESSED, 'utf8'))[name] : null; const extra = { routes: list, more, again, pictures: true, pressed: had ? new Set(had) : null }; if (list.length) { console.log(`${name}: ${list.length} page types in the code, ${more.length} addresses of its own and from its emails and alerts`); writeFileSync(`${process.env.SIM_OUT ?? 'sim-out'}/${name}-routes.json`, JSON.stringify({ name, routes: list })); }
  const one = async () => { for (let t = todo.shift(); t; t = todo.shift()) await simulate({ browser, site, name, who: t.w, ...extra, ...t.o, sizes: [t.s] }).catch((e) => console.log(`${name} ${t.w} ${t.s}: ${e.message}`)); };
  await Promise.all(Array.from({ length: together }, one));
  // a person without an account opens the links that came with the emails and texts the presses above sent (a quote, a pay link, a document to sign)
  const was = new Set(more.map((x) => x.p)); const sent = guests(again(), was); if (sent.length) await simulate({ browser, site, name, who: 'guest', ...extra, more: sent, again: null, start: sent[0].p, pages: 1, within: '.', sizes: sizes.slice(0, 1) }).catch((e) => console.log(`${name} guest: ${e.message}`));
}
