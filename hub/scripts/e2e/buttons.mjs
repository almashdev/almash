// Presses the hub's buttons the way a person does and checks what changed in the hub and in the fake business (REQ-116).
// Start a fresh rig.mjs first: this changes its data.
//   node --experimental-strip-types scripts/e2e/buttons.mjs
import { BASE, accounts, chromium, control, inspect, signIn, sql, watch } from './lib.mjs';
import { codeAt } from '../../src/lib/auth/totp.ts';

const browser = await chromium.launch(); let bad = 0, checks = 0;
const only = process.argv[2];
const check = (name, ok, detail = '') => { checks++; if (!ok) { bad++; console.log(`FAIL ${name} ${String(detail).slice(0, 300)}`); } };
const log = async (f) => (await (await fetch(`${process.env.HUB_E2E_CONTROL_URL ?? 'http://127.0.0.1:3299'}/log`)).json()).filter(f);
const one = async (q) => (await sql(q))[0]?.v;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 12_000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await wait(200); } return v; };

const { ctx, page } = await signIn(browser, 'owner'); page.setDefaultTimeout(12_000);
const w = watch(page); page.on('dialog', (d) => d.accept());
const go = async (p) => { await page.goto(p); await page.waitForLoadState('networkidle').catch(() => {}); };
/** Presses a button; fills its pop-up by label (true ticks, an array picks an option by its text) and submits. */
const closeKept = async () => { const k = page.locator('.h-kept'); if (await k.count()) await k.getByRole('button', { name: /^(I have copied it|Close)$/ }).click(); };
const press = async (where, name, fill, submit) => {
  await closeKept();
  await where.getByRole('button', { name, exact: typeof name === 'string' }).first().click();
  const d = page.locator('dialog.h-dialog:not(.h-kept)[open]');
  if (fill === undefined) return;
  await d.waitFor();
  for (const [l, v] of Object.entries(fill)) { const f = d.getByLabel(l).first(); if (v === true || v === false) await f.setChecked(v); else if (Array.isArray(v)) await f.selectOption(v[0] === undefined ? { index: 1 } : { label: v[0] }); else await f.fill(String(v)); }
  const odd = await inspect(page, 1440); if (odd.length) check(`the "${name}" pop-up reads well`, false, odd.join('; '));
  await (submit ? d.getByRole('button', { name: submit }) : d.locator('button[type=submit]')).click();
  await d.waitFor({ state: 'detached' }).catch(async () => check(`"${name}" closes its pop-up`, false, await d.innerText()));
};
const row = (id, text) => page.getByTestId(id).locator('tbody tr').filter({ hasText: text }).first();
const part = async (name, f) => { if (only && !name.includes(only)) return; try { await f(); } catch (e) { check(`${name}: ran to the end`, false, e.message.split('\n').slice(0, 3).join(' ')); await page.keyboard.press('Escape').catch(() => {}); } const errs = w.take(); check(`${name}: no console or server error`, !errs.length, [...new Set(errs)].join(' | ')); };

await part('inbox', async () => {
  await go('/inbox'); const items = page.getByTestId('approval'); const n = await items.count();
  const t = async (l) => (await l.locator('.h-aq__title').innerText()).trim();
  const plain = items.filter({ has: page.getByRole('button', { name: 'Approve', exact: true }) });
  const a = await t(plain.first()); await plain.first().getByRole('button', { name: 'Approve', exact: true }).click();
  check('an approval leaves the list at once', (await items.count()) === n - 1); check('nothing is sent during the undo time', !(await log((x) => /approval/.test(x.body?.action ?? x.action ?? ''))).length);
  await page.getByTestId('undo').getByRole('button', { name: 'Undo' }).click(); await page.getByText('Taken back').waitFor();
  check('Undo brings it back', (await items.count()) === n && (await t(plain.first())) === a);
  await plain.first().getByRole('button', { name: 'Approve', exact: true }).click(); await page.getByText('1 approved.').waitFor({ timeout: 15_000 });
  const sent = await log((x) => x.path === '/actions'); check('then the business is told, as this person', sent.length === 1 && sent[0].actor === accounts.owner.id, JSON.stringify(sent));
  await plain.first().getByRole('button', { name: 'Decline', exact: true }).click(); await page.locator('#aq-r').fill('Wrong picture'); await page.locator('dialog[open]').getByRole('button', { name: 'Decline' }).click();
  await page.getByText('1 declined.').waitFor({ timeout: 15_000 }); check('a decline carries its reason', /Wrong picture/.test(JSON.stringify((await log((x) => x.path === '/actions')).at(-1))));
  // left during the Undo time: closing the tab still sends the decision
  { const was = (await log((x) => x.path === '/actions')).length; const p2 = await page.context().newPage(); await p2.goto(page.url());
    await p2.getByTestId('approval').filter({ has: p2.getByRole('button', { name: 'Approve', exact: true }) }).first().getByRole('button', { name: 'Approve', exact: true }).click(); await p2.getByTestId('undo').waitFor();
    await p2.close({ runBeforeUnload: true }); await page.waitForTimeout(1500); check('closing the tab sends the held approval', (await log((x) => x.path === '/actions')).length === was + 1); await page.reload(); await items.first().waitFor(); }
  const rev = items.filter({ has: page.getByRole('button', { name: 'Reply', exact: true }) });
  if (await rev.count()) { await rev.first().getByRole('button', { name: 'Reply', exact: true }).click(); await page.locator('#aq-r').fill('Thank you for your kind words.'); await page.locator('dialog[open]').getByRole('button', { name: 'Reply' }).click(); await page.getByText('1 approved.').waitFor({ timeout: 15_000 }); check('a review gets its reply', /kind words/.test(JSON.stringify((await log((x) => x.path === '/actions')).at(-1)))); }
  const before = (await log((x) => x.path === '/actions')).length; await page.locator('body').click({ position: { x: 5, y: 400 } });
  for (let i = 0; i < 30 && !(await page.getByRole('button', { name: 'Approve 2 selected' }).count()); i++) { await page.keyboard.press('j'); await page.keyboard.press('x'); await wait(40); }
  check('the keys j and x select, and only what can be decided here', (await page.locator('.h-aq__item.is-sel').count()) === 2 && (await page.locator('.h-aq__item.is-sel input:checked').count()) === 2);
  await page.keyboard.press('A'); await page.keyboard.press('u'); await wait(500); check('u takes a bulk approval back', (await log((x) => x.path === '/actions')).length === before);
  const all = await page.getByTestId('approve-all').innerText(); await page.getByTestId('approve-all').click(); await page.getByText(/\d+ approved\./).waitFor({ timeout: 40_000 });
  const said = await page.getByText(/\d+ approved\./).innerText(); check('approve all decides every one it named', /\d+/.exec(all)[0] === /\d+/.exec(said)[0] && (await log((x) => x.path === '/actions')).length > before, `${all} / ${said}`);
  await until(async () => (await one(`select count(*)::int as v from hub.approval where status = 'pending' and not coalesce((data->>'money')::boolean, false)`).catch(() => 0)) === 0, 1000);
  check('what is left is only decided in its business', (await page.getByRole('button', { name: 'Approve', exact: true }).count()) === 0);
});

await part('todos', async () => {
  await go('/todos'); const trs = page.getByTestId('todos').locator('tbody tr'); const name = async (i) => (await trs.nth(i).locator('a').first().innerText()).trim();
  const biz = async (i) => trs.nth(i).locator('.h-biz').getAttribute('data-biz'); const said = (action) => async () => (await log((x) => x.path === '/actions' && x.action === action)).at(-1);
  const b0 = await biz(0); await press(trs.nth(0), 'Close', { 'Note (optional)': 'Called them' }); const c = await until(said('todo.close')); check('Close goes to the right business with the note', c?.slug === b0 && /Called them/.test(JSON.stringify(c)), JSON.stringify(c));
  await go('/todos?assignee=none'); const tn = await name(0); await press(trs.nth(0), 'Take it'); const tk = await until(said('todo.assign')); check('Take it assigns to me', tk?.params?.staff_id === accounts.owner.id, JSON.stringify(tk));
  await go('/todos?assignee=me'); check('and it is under Mine', (await page.getByTestId('todos').innerText()).includes(tn));
  await press(trs.nth(0), 'Snooze', { 'Bring it back': [undefined] }); check('Snooze sends a time', !!(await until(said('todo.snooze')))?.params?.until);
  await go('/todos?status=snoozed'); check('and it is under Snoozed', (await trs.count()) >= 1);
  await go('/todos?business=cleanguys'); await press(trs.nth(0), 'Give', { 'Who does it': ['Sam Sales'] }); await until(async () => (await said('todo.assign')())?.params?.staff_id === accounts.sales.id); check('Give assigns to a colleague', (await said('todo.assign')())?.params?.staff_id === accounts.sales.id);
  await go('/todos'); for (const i of [0, 1, 2]) await trs.nth(i).locator('input[data-pick]').check(); const n0 = (await log((x) => x.action === 'todo.close')).length;
  await page.getByTestId('bulk').getByRole('button', { name: 'Close', exact: true }).click(); await until(async () => (await log((x) => x.action === 'todo.close')).length === n0 + 3, 20_000); check('three closed at once', (await log((x) => x.action === 'todo.close')).length === n0 + 3);
  await page.getByTestId('bulk').waitFor({ state: 'detached' }); await go('/todos'); const n1 = (await log((x) => x.action === 'todo.snooze')).length;
  for (const i of [0, 1]) await trs.nth(i).locator('input[data-pick]').check(); await page.getByLabel('Snooze the selected To-dos').selectOption({ index: 1 }); await until(async () => (await log((x) => x.action === 'todo.snooze')).length === n1 + 2, 20_000); check('two snoozed at once', (await log((x) => x.action === 'todo.snooze')).length === n1 + 2);
  await go('/todos?assignee=me&business=zillions'); await press(page.getByTestId('saved-views'), 'Save these filters', { Name: 'Mine in Zillions' }); await page.getByRole('link', { name: 'Mine in Zillions' }).waitFor(); check('a view is saved', true);
  await go('/todos'); await page.getByRole('link', { name: 'Mine in Zillions' }).click(); await page.waitForURL(/business=zillions/); await press(page.getByTestId('saved-views'), 'Remove this view', {}); await page.getByRole('link', { name: 'Mine in Zillions' }).waitFor({ state: 'detached' }); check('and removed', true);
});

await part('leads', async () => {
  await go('/leads?who=none'); const trs = page.getByTestId('leads').locator('tbody tr'); const said = (a) => until(async () => (await log((x) => x.action === a)).at(-1));
  await press(trs.nth(0), 'Take it'); check('a lead is claimed', (await said('lead.assign'))?.params?.staff_id === accounts.owner.id);
  await press(trs.nth(1), 'Note', { Note: 'Wants a call on Friday' }); check('a note reaches the business', /Friday/.test(JSON.stringify(await said('lead.note'))));
  await press(trs.nth(1), 'Status', { Status: ['Qualified'] }); check('a status reaches the business', (await said('lead.status'))?.params?.status === 'qualified');
  await go('/leads?business=cleanguys'); await press(trs.nth(0), 'Give', { 'Who follows it up': ['Sasha Service'] }); await until(async () => (await said('lead.assign'))?.params?.staff_id === accounts.service.id); check('a lead is given to a colleague', (await said('lead.assign'))?.params?.staff_id === accounts.service.id);
  await go('/leads'); await page.locator('.h-sortbar select').selectOption({ index: 1 }); await page.waitForURL(/sort=/); check('the sort is kept in the address', /sort=/.test(page.url()), page.url());
});

await part('alerts', async () => {
  await go('/alerts'); const n = await page.getByRole('button', { name: 'Seen', exact: true }).count(); await page.getByRole('button', { name: 'Seen', exact: true }).first().click();
  await until(async () => (await page.getByRole('button', { name: 'Seen', exact: true }).count()) < n); check('Seen marks one', (await page.getByRole('button', { name: 'Seen', exact: true }).count()) === n - 1);
  await page.getByRole('button', { name: 'Mark all seen' }).click(); await page.getByRole('button', { name: 'Mark all seen' }).waitFor({ state: 'detached' }); await go('/alerts'); const nb = await page.locator('.h-bell b').count() ? await page.locator('main').innerText() : ''; check('the bell is empty', !nb, nb);
});

await part('hiring', async () => {
  await go('/hiring'); await press(page, 'Add a candidate', { 'Business and role': ['CleanGuys: Sales'], Name: 'Tess Applicant', Email: 'tess@example.test' });
  check('a candidate is added', (await until(() => one(`select business || ':' || role || ':' || stage as v from hub.hire_candidate where email = 'tess@example.test'`))) === 'cleanguys:sales:applied');
  const card = () => page.locator('.h-list li').filter({ hasText: 'Tess Applicant' }); await card().waitFor(); const stage = (s) => until(async () => (await one(`select stage as v from hub.hire_candidate where email = 'tess@example.test'`)) === s);
  for (const [b, s] of [['Screen', 'screen'], ['Interview', 'interview'], ['Offer', 'offer']]) { await press(card(), b, { Note: `To ${b}`, 'Score (0 to 100)': 80 }); check(`moved to ${b}`, await stage(s)); await until(() => page.locator(`#stage-${s} li`).filter({ hasText: 'Tess Applicant' }).count()); }
  await press(card(), 'Note', { Note: 'Starts Monday' }); check('a note is kept', await until(() => one(`select count(*)::int as v from hub.hire_note where text = 'Starts Monday'`)));
  await press(card(), 'Hire', {}); await page.getByText('Setup password').first().waitFor().catch(() => {}); check('Hire makes the account with the role', (await until(() => one(`select m.business || ':' || m.role as v from hub.staff s join hub.membership m on m.staff_id = s.id where s.email = 'tess@example.test'`))) === 'cleanguys:sales');
  check('the setup password is on screen to copy', (await page.getByText(/password/i).count()) > 0);
  // the referral (0036): the email's button puts a person in the Sales pipeline, opening the page does not
  await sql(`update hub.hire_candidate set role = 'service' where stage = 'interview'`); await go('/hiring');
  const ref = page.locator('#stage-interview .h-list li').first(); await press(ref, /^Refer to /, {}); await ref.getByText('Referral sent').waitFor();
  const link = (await until(() => one(`select substring(text from '/careers/yes/[0-9a-f]{48}') as v from hub.email_outbox where template = 'applicant_referred'`))) ?? ''; const guest = await browser.newContext({ baseURL: BASE });
  for (const width of [375, 1440]) { const g = await guest.newPage(); const eyes = watch(g); await g.setViewportSize({ width, height: 800 }); await g.goto(link); const odd = [...(await inspect(g, width)), ...eyes.take()]; check(`the referral page reads well at ${width}`, !odd.length, odd.join('; ')); if (process.env.HUB_E2E_SHOTS) await g.screenshot({ path: `${process.env.HUB_E2E_SHOTS}/yes-${width}.png` }); await g.close(); }
  check('opening the page puts nobody in', !(await one(`select 1 as v from hub.hire_candidate where source = 'referral'`)));
  const yes = await guest.newPage(); await yes.goto(link); await yes.getByRole('button', { name: /^Yes, put me in / }).click(); await yes.getByText('Choose the country you live in.').waitFor(); check('the country is asked for in words', true);
  await yes.getByLabel('Country you live in').selectOption({ index: 1 }); await yes.getByRole('button', { name: /^Yes, put me in / }).click(); await yes.getByRole('heading', { name: /^You are in/ }).waitFor(); check('one press puts them in', (await one(`select count(*)::int as v from hub.hire_candidate where source = 'referral' and stage = 'applied'`)) === 1);
  await yes.goto(`/careers/yes/${'0'.repeat(48)}`); check('an unknown link says so', (await yes.getByText('This link is not valid.').count()) === 1); await guest.close();
  await go('/hiring'); const dec = page.locator('#stage-applied .h-list li, #stage-screen .h-list li').first(); await press(dec, 'Decline', { 'Why (kept in the notes)': 'No experience' }); check('declined', (await until(() => one(`select count(*)::int as v from hub.hire_candidate where stage = 'declined'`))) >= 2);
  await press(page, 'Add a role', { 'Business, and the staff role a hire gets': ['Zillions: Sales'], 'Address (lower case, hyphens): almash.ca/careers/...': 'test-seller', Title: 'Test seller', 'One or two sentences': 'Sells to the people who write to us every day.' });
  const li = page.locator('li').filter({ hasText: 'careers/test-seller' }); await li.waitFor(); await press(li, 'Edit', { Title: 'Senior test seller' }); check('a role is edited', await until(() => one(`select count(*)::int as v from hub.hire_role where title = 'Senior test seller'`)));
  await press(li, 'Pause', {}); await li.getByRole('button', { name: 'Reopen' }).click(); await li.getByRole('button', { name: 'Filled' }).waitFor(); await press(li, 'Filled', {}); check('paused, reopened, filled', (await until(async () => (await one(`select status as v from hub.hire_role where slug = 'test-seller'`)) === 'filled')));
});

await part('staff', async () => {
  await go('/staff'); await press(page, 'Invite', { Name: 'Ivy Invited', Email: 'ivy@example.test' }); await row('staff', 'ivy@example.test').waitFor(); check('invited', true);
  const open = async (who) => { await go('/staff'); const r = row('staff', who); await r.locator('summary').click(); return r; }; const st = () => one(`select status as v from hub.staff where email = 'ivy@example.test'`);
  await press(await open('ivy@example.test'), 'Give a role', { 'Business and role': ['Ajar: Service'] }); check('a role is given and pushed', (await until(() => one(`select role as v from hub.membership m join hub.staff s on s.id = m.staff_id where s.email = 'ivy@example.test' and m.business = 'ajar' and m.status = 'active'`))) === 'service' && (await until(async () => (await log((x) => x.path === '/staff/sync' && x.slug === 'ajar')).length)));
  await press(await open('ivy@example.test'), 'Suspend', {}); check('suspended', await until(async () => (await st()) === 'suspended'));
  await press(await open('ivy@example.test'), 'Reactivate'); check('reactivated', await until(async () => ['active', 'invited'].includes(await st())));
  await press(await open('ivy@example.test'), 'End Ajar', {}); check('a role is ended', await until(async () => (await one(`select m.status as v from hub.membership m join hub.staff s on s.id = m.staff_id where s.email = 'ivy@example.test' and m.business = 'ajar'`)) !== 'active'));
  await signIn(browser, 'field'); const r = await open('field@example.test'); await r.getByRole('link', { name: /Signed in on/ }).click(); await page.locator('#sessions').waitFor(); await press(page, 'End session'); check('a session is ended', await until(async () => (await one(`select count(*)::int as v from hub.session where staff_id = '${accounts.field.id}' and revoked_at is null`)) === 0));
  await press(await open('field@example.test'), 'Reset authenticator', {}); check('an authenticator is reset', await until(async () => (await one(`select (totp_confirmed_at is null)::text as v from hub.staff where id = '${accounts.field.id}'`)) === 'true'));
});

await part('businesses', async () => {
  await go('/businesses'); const card = page.locator('section[aria-labelledby="b-ajar"]'); await press(card, 'Edit', { Name: 'Ajar Rentals' }); check('a business is renamed', (await until(async () => (await one(`select name as v from hub.business where slug = 'ajar'`)) === 'Ajar Rentals')));
  await press(card, 'Edit', { Name: 'Ajar' }); await press(card, 'New business key', {}); await page.locator('.h-kept').waitFor(); check('a new key is shown once', (await page.locator('.h-kept').innerText()).length > 20); await closeKept(); check('and gone after', (await page.locator('.h-kept').count()) === 0);
  // the daily check of the pay pages (0045): a change is shown with its cause, and the owner accepts it
  await sql(`update hub.payment_page set result = 'changed', causes = '{a script file changed without a release: /_next/static/chunks/a1.js}', found = '{"hosts":[]}', checked_at = now(), taken_at = now(), unread_since = null where business = 'ajar'`);
  await go('/businesses'); check('a changed pay page names its cause', /Payment page\s*checked today at .*: a script file changed without a release/.test(await card.innerText())); await press(card, 'Accept the change on /pay', {});
  check('and is accepted', (await until(async () => (await one(`select result as v from hub.payment_page where business = 'ajar'`)) === 'same')));
});

await part('cards', async () => {
  await go('/cards'); await press(page, 'Add a brand', { Slug: 'lemon', Name: 'Lemon Stand', 'How the card is read': ['Read-only key'], 'Card address (https, read-only key only)': 'https://lemon.example.test/card', 'Read-only key (typed once, kept sealed, never shown again)': 'not-a-real-key-000000' });
  check('a card is added with its key sealed', (await until(() => one(`select count(*)::int as v from hub.business_card where slug = 'lemon' and to_jsonb(business_card)::text !~ 'not-a-real-key'`))) === 1);
});

await part('growth', async () => {
  await go('/growth'); await press(page, 'Add a site', { Business: ['Zillions'], 'Site or business': 'Test directory', Steps: 'Open it and add the business.', 'Where to do it': 'https://directory.example.test/' }); const r = row('growth-sites', 'Test directory'); await r.waitFor();
  await press(r, 'Record', { 'What happened': ['It is live'], 'Address of the live page': 'https://directory.example.test/zillions' }); check('a listing is recorded', (await until(async () => (await one(`select status as v from hub.growth_target where name = 'Test directory'`)) === 'live')));
  await go('/growth?view=promos'); const day = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10); await press(page, 'Add a promo', { Business: ['Zillions'], 'Sale or event': 'Test sale', Day: day }); const p = row('growth-promos', 'Test sale'); await p.waitFor();
  await press(p, 'Plan', { 'The offer': '10% off' }); await p.getByRole('button', { name: 'It is on' }).waitFor(); await press(p, 'Skip', {}); await press(p, 'Put back'); check('a promo is planned, skipped and put back', await until(async () => ['open', 'planned'].includes(await one(`select status as v from hub.promo where offer = '10% off' or status = 'open' order by (offer = '10% off') desc nulls last limit 1`))));
  await go('/growth?view=posts&business=zillions'); const art = row('growth-posts', 'LinkedIn article').first(); await art.getByText('Read and copy').click(); await art.getByRole('button', { name: 'Copy', exact: true }).waitFor(); check('a ready post shows its words with our own address', /https:\/\/zillions\.example\.test/.test(await art.innerText()));
  await press(art, 'I published it', { 'Address of the post': 'https://posts.example.test/zillions-1' }); check('a published post is recorded and joins the links', (await until(() => one(`select count(*)::int as v from hub.growth_target t join hub.growth_post p on p.target_id = t.id where t.live_url = 'https://posts.example.test/zillions-1' and t.kind = 'backlink'`))) === 1);
  await go('/growth?view=found&business=zillions'); await press(page, 'Record the questions', { 'Who was asked': ['Gemini'], 'Questions that named us': '2, 7' }); check('the questions that named us are recorded', (await until(() => one(`select array_to_string(named, ',') as v from hub.found_answer where business = 'zillions' and engine = 'gemini' order by week_of desc limit 1`))) === '2,7');
  await go('/growth?view=people'); await press(page.locator('.h-card').filter({ hasText: 'Zillions' }).first(), 'Choose', {}); await page.getByRole('button', { name: 'Remove', exact: true }).first().waitFor(); await press(page, 'Remove', {}); await page.getByRole('button', { name: 'Remove', exact: true }).first().waitFor({ state: 'detached' }); check('a growth operator is chosen and removed', true);
});

await part('money', async () => {
  await go('/money'); await press(page, 'Set a goal', { 'Net earnings in a month (CAD)': 30000 }); check('a goal is saved', (await until(() => one(`select count(*)::int as v from hub.money_goal`))) === 1); await page.locator('.h-goal progress').waitFor();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download for a spreadsheet' }).click()]); let csv = ''; for await (const c of await d.createReadStream()) csv += c;
  check('the file has a head and a row per business and day', csv.split('\n').length > 20 && /business/i.test(csv.split('\n')[0]) && !/undefined|NaN/.test(csv), csv.slice(0, 200));
  await page.getByRole('link', { name: 'This week', exact: true }).click(); await page.waitForURL(/week/); await page.getByLabel('From').fill('2026-12-01'); await page.getByLabel('To', { exact: true }).fill('2026-12-10'); await page.getByRole('button', { name: 'Show' }).click(); await page.waitForURL(/2026-12-01/); check('a range of my own', /Dec 1/.test(await page.locator('main').innerText()));
});

await part('meeting', async () => {
  await go('/meeting'); await press(page, 'Change the schedule', { Day: ['Wednesday'], 'Time (Toronto)': '11:30' }); await page.getByText(/Wednesday at 11:30/).waitFor(); check('the schedule changes', true);
  await press(page, 'Skip the next meeting', { 'Why (everyone sees it)': 'Holiday' }); await page.getByRole('button', { name: /^Put back/ }).click(); await page.getByRole('button', { name: /^Put back/ }).waitFor({ state: 'detached' }); check('skipped and put back', true);
  await press(page, 'Add a tech update', { Title: 'Test update', 'What changed, in one or two sentences': 'Buttons are quicker.' }); await page.getByText('Buttons are quicker.').first().waitFor(); await press(page, 'Choose the top incident', { 'Or describe it yourself': 'Nothing broke' }); await page.getByRole('button', { name: 'Rebuild the slides' }).click();
  check('the slides are rebuilt', await until(() => one(`select count(*)::int as v from hub.meeting_deck`))); await press(page, 'Add my birthday', { Month: ['May'], Day: 4 }).catch(async () => { await page.keyboard.press('Escape'); throw new Error('the birthday form'); });
  await page.getByRole('button', { name: 'Remove', exact: true }).waitFor(); await press(page, 'Remove', {}); await page.getByRole('button', { name: 'Add my birthday' }).waitFor(); check('a birthday is added and removed', true);
});

await part('agents and phone', async () => {
  await sql(`update hub.agent_role set enabled = true, staff_id = '${accounts.nobody.id}' where role = 'admin'`); await go('/agents'); await press(page, 'Ask', { 'What should the agent do?': 'Write the price list' }); await row('agent-items', 'Write the price list').waitFor(); await press(row('agent-items', 'Write the price list'), 'Cancel', {}); check('an agent is asked and the item cancelled', await until(async () => (await one(`select status as v from hub.agent_item limit 1`)) === 'cancelled'));
  await go('/phone'); await page.getByTestId('phone').locator('a').first().click(); await page.waitForURL(/thread=/); await press(page, 'Add a note', { Note: 'Will pick it up at five' }); await page.getByText('Will pick it up at five').first().waitFor(); check('a call note is kept', true);
  await press(page, 'Name this contact', { "Name (empty: the business records' name)": 'Pat Pickup' }); await page.getByText('Pat Pickup').first().waitFor(); await page.getByRole('button', { name: 'File under Zillions' }).click(); await page.getByRole('button', { name: 'Unfile Zillions' }).click(); await page.getByRole('button', { name: 'File under Zillions' }).waitFor(); check('a contact is named, filed and unfiled', true);
  await go('/phone'); await press(page, 'Change the line', { Name: 'The main line' }); check('the line is renamed', await until(async () => (await one(`select label as v from hub.comms_line limit 1`)) === 'The main line'));
  // 0037: texts to missed callers are off until the owner turns them on; a number is put on the never-text list and taken off
  const texts = () => one(`select value as v from hub.setting where key = 'comms.missed_texts'`);
  check('automatic texts are off to begin with', (await texts()) === false); await press(page, 'Turn texts on', {}); check('the owner turns them on', await until(async () => (await texts()) === true)); await press(page, 'Turn texts off'); check('and off', await until(async () => (await texts()) === false));
  await page.getByTestId('missed-never').locator('summary').click(); await press(page, 'Add a number', { 'Phone number': '+1 416 555 0177', Why: ['Supplier'] }); check('a number is put on the never-text list', await until(async () => (await one(`select reason as v from hub.phone_no_auto limit 1`)) === 'supplier'));
  await page.getByTestId('missed-never').getByRole('button', { name: 'Take off' }).click(); check('and taken off', await until(async () => (await one(`select count(*)::int as v from hub.phone_no_auto`)) === 0));
});

await part('customers', async () => {
  await go('/people'); const m = page.getByTestId('matches'); const n = Number(/\d+/.exec(await m.locator('h2').innerText())[0]); const left = (k) => until(async () => Number(/\d+/.exec(await m.locator('h2').innerText())[0]) === k);
  await m.getByRole('button', { name: 'Same person' }).first().click(); check('a match is confirmed', await left(n - 1)); await m.getByRole('button', { name: 'Not the same' }).first().click(); check('and one refused', await left(n - 2));
  await page.locator('#h-q').fill('Avery'); await page.keyboard.press('Enter'); await page.waitForURL(/q=Avery/); await page.locator('main .h-list a').first().click(); await page.waitForURL(/id=/); check('a customer opens', (await page.locator('main .h-card').count()) >= 1); await page.getByRole('button', { name: 'Unlink' }).first().click(); await page.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click(); check('Cancel changes nothing', (await page.getByRole('button', { name: 'Unlink' }).count()) > 0);
});

await part('header and settings', async () => {
  await go('/today'); await page.keyboard.press('Control+k'); await page.locator('#h-menu-q').fill('staff'); await page.keyboard.press('Enter'); await page.waitForURL(/\/staff/); check('Ctrl K finds a page', true); await page.getByRole('heading', { name: 'Staff', exact: true }).waitFor();
  await page.keyboard.press('Control+k'); await page.locator('#h-menu-q').fill('Harper'); await page.locator('.h-menu__found a').last().click(); await page.waitForURL(/\/search\?q=Harper/); await page.getByText('Leads and orders').waitFor(); check('and searches every business', /Harper/.test(await page.locator('main').innerText()));
  await page.getByTestId('bug-report-open').click(); const d = page.getByTestId('bug-report-dialog'); await d.waitFor(); await page.getByTestId('bug-report-happened').fill('The test pressed this button and nothing happened.'); await d.getByRole('radio').last().check(); await d.locator('.akbr-pics img').first().waitFor(); check('its picture shows', await d.locator('.akbr-pics img').first().evaluate((i) => i.complete && i.naturalWidth > 100)); await page.getByTestId('bug-report-send').click(); check('a bug report is kept', await until(() => one(`select count(*)::int as v from hub.bug_report`)));
  await page.keyboard.press('Escape'); await go('/bug-reports'); await page.locator('main a[href^="/bug-reports/"]').first().click(); await page.waitForURL(/bug-reports\/.+/); await page.getByTestId('bug-update').click(); await page.locator('dialog.h-dialog:not(.h-kept)[open]').getByLabel('Status').selectOption({ label: 'Fixed' }); await page.getByTestId('bug-update-submit').click(); check('and its status set', await until(async () => (await one(`select status as v from hub.bug_report limit 1`)) === 'fixed'));
  await go('/today'); await page.getByRole('button', { name: /Guide me/ }).click(); await wait(500); check('Guide me opens its list', (await page.locator('[class^="gm-"]').count()) > 1); await page.keyboard.press('Escape');
  await go('/preferences'); await press(page, 'Change my digests', { 'The week, on Mondays': true }).catch(async () => { check('the digest form', false, await page.locator('dialog[open]').innerText()); await page.keyboard.press('Escape'); }); check('the weekly email is switched on', await until(() => one(`select count(*)::int as v from hub.notify_pref where digest_weekly`)));
  const other = await signIn(browser, 'owner'); await go('/preferences'); await press(page.locator('main .h-list'), 'Sign out', {}); await wait(800); await other.page.goto('/today'); check('the other device is signed out', /sign-in/.test(other.page.url()), other.page.url()); await other.ctx.close();
  await go('/audit'); await page.getByRole('button', { name: 'Check the chain' }).click(); await page.locator('.pill, .h-err').first().waitFor(); check('the audit chain is whole', !(await page.locator('.h-err').count()), await page.locator('.h-head').innerText());
});

await part('first sign-in', async () => {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }); const p = await c.newPage(); p.setDefaultTimeout(12_000); await control('/reset-limits');
  await p.goto('/leads'); await p.fill('#email', 'newbie@example.test'); await p.fill('#password', 'wrong password here'); await p.click('button[type=submit]'); await p.locator('[role=alert].alert').waitFor(); check('a wrong password is said in words', true);
  await p.fill('#email', 'newbie@example.test'); await p.fill('#password', accounts.newbie.password); await p.click('button[type=submit]'); await p.getByRole('button', { name: 'Set up my authenticator' }).click();
  const secret = (await p.locator('p.mono').innerText()).replace(/\s/g, ''); await p.fill('#code', '000000'); await p.click('button[type=submit]'); await p.locator('[role=alert].alert').waitFor();
  const odd = await inspect(p, 375); check('the set-up page reads well on a phone', !odd.filter((x) => !/h1/.test(x)).length, odd.join('; '));
  if (!(await p.locator('#code').count())) check('a wrong code keeps the same QR code', false); await p.fill('#code', codeAt(secret)); await p.click('button[type=submit]'); check('ten recovery codes', (await p.getByTestId('recovery-codes').locator('li').count().catch(() => 0)) === 10 || (await until(() => p.getByTestId('recovery-codes').locator('li').count())) === 10);
  await p.getByRole('link', { name: /I saved them/ }).click(); await p.waitForURL(/\/leads/); check('then the page that was asked for', true); await p.getByTestId('nav-menu').click(); await p.locator('.h-menu').getByRole('button', { name: 'Sign out' }).click(); await p.waitForURL(/sign-in/); check('signed out from the phone menu', true); await c.close();
});

await part('phone: swipe and tap', async () => {
  const m = await signIn(browser, 'admin', 375); await m.page.goto('/today'); await m.page.waitForLoadState('networkidle'); const take = m.page.getByTestId('needs-now').getByRole('button').first(); const l = await take.innerText(); await take.click(); if (await m.page.locator('dialog.h-dialog:not(.h-kept)[open]').count()) await m.page.locator('dialog.h-dialog[open] button[type=submit]').click(); await wait(1500);
  check(`"${l}" on Today works on a phone`, !(await m.page.locator('.h-err').count())); await m.page.getByTestId('nav-menu').click(); check('the menu opens as a sheet', await m.page.locator('.h-menu[open]').isVisible()); await m.ctx.close();
});

const demo = await signIn(browser, 'demo'); await demo.page.getByRole('button', { name: 'Sign out' }).click(); await demo.page.waitForURL(/sign-in/); check('the demo account signs out', true);
await ctx.close(); await browser.close();
console.log(`${checks} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
