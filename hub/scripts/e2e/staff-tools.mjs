// A made-up person in every role does the main thing in each shared staff tool (REQ-046), through the page, and the hub and the fake
// business are asked what they kept. What a role may NOT do is in access.mjs; every page as every role is in crawl.mjs; the owner's
// other buttons are in buttons.mjs. Start a fresh rig.mjs first: this changes its data.
//   node --experimental-strip-types scripts/e2e/staff-tools.mjs
import { BASE, CONTROL, accounts, chromium, inspect, signIn, sql, watch } from './lib.mjs';

const browser = await chromium.launch(); let bad = 0, checks = 0;
const check = (name, ok, detail = '') => { checks++; if (!ok) { bad++; console.log(`FAIL ${name} ${String(detail).slice(0, 400)}`); } };
const one = async (q) => { const r = await sql(q); if (r.error) throw new Error(r.error); return r[0]?.v; };
const sent = async (f) => (await (await fetch(`${CONTROL}/log`)).json()).filter((x) => x.path === '/actions' && f(x));
const until = async (f, ms = 12_000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return v; };
const shots = process.env.HUB_E2E_SHOTS;

// what each role does in CleanGuys (the owner in Ajar): the To do of its own role, and one it must not see
const DOES = {
  owner: { biz: 'ajar', name: 'Ajar', todo: 'Approve the week schedule' }, admin: { biz: 'cleanguys', name: 'CleanGuys', todo: 'Update the photo on the home page' },
  sales: { biz: 'cleanguys', name: 'CleanGuys', todo: 'Check the proof before printing', hidden: 'Chase a missing form' }, service: { biz: 'cleanguys', name: 'CleanGuys', todo: 'Confirm the address for tomorrow', hidden: 'Check the proof before printing' },
  finance: { biz: 'cleanguys', name: 'CleanGuys', todo: 'Chase a missing form', hidden: 'Approve the week schedule' }, field: { biz: 'cleanguys', name: 'CleanGuys', todo: 'Call the supplier', hidden: 'Chase a missing form' }
};
// the minute tick has read the businesses once; a meeting that starts in five minutes, so its room is open; an interview
check('the list of people waiting is filled by the minute step', await until(() => one(`select count(*)::int as v from hub.waiting where closed_at is null and business = 'cleanguys' and kind = 'chat'`), 100_000));
await sql(`insert into hub.setting (key, value) select 'meeting.weekly', app._meeting_cfg() || jsonb_build_object('on', true, 'calls', 'in_site', 'dow', extract(isodow from t)::int, 'at', to_char(t, 'HH24:MI')) from (select now() at time zone 'America/Toronto' + interval '5 minutes' as t) x on conflict (key) do update set value = excluded.value`);
// a person of ours just answered a caller whom CleanGuys knows, and one whom Ajar knows: the minute step hands over what was agreed (0063)
await sql(`update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours'`);
for (const [n, biz] of [['61', 'cleanguys'], ['62', 'ajar']]) { await sql(`select app.comms_record((select e164 from hub.comms_line limit 1), jsonb_build_object('ext_id', 'E2E-STEPS-${n}', 'channel', 'call', 'direction', 'in', 'number', '+155501777${n}', 'status', 'ended', 'at', now() - interval '12 minutes',
  'answered_at', now() - interval '11 minutes', 'ended_at', now() - interval '6 minutes', 'duration', 300, 'summary', '["They want Friday."]'::jsonb, 'next_steps', '["Send the price."]'::jsonb, 'transcript', '[{"who": "them", "text": "a private word"}]'::jsonb)) as v`);
  await sql(`insert into hub.phone_thread_match (thread_id, business, customer_id, source) select t.id, '${biz}', 'C00', 'directory' from hub.phone_thread t where t.e164 = '+155501777${n}'`); }
const interview = await one(`select id as v from hub.hire_candidate where stage = 'interview' and business = 'cleanguys' limit 1`);

for (const [who, d] of Object.entries(DOES)) {
  const { ctx, page } = await signIn(browser, who); page.setDefaultTimeout(12_000); const w = watch(page); const id = accounts[who].id;
  const go = async (p) => { await page.goto(p); await page.waitForLoadState('networkidle').catch(() => {}); };
  const part = async (name, f) => { try { await f(); } catch (e) { check(`${who}, ${name}: ran to the end`, false, e.message.split('\n').slice(0, 3).join(' ')); await page.keyboard.press('Escape').catch(() => {}); } const errs = w.take(); check(`${who}, ${name}: no console or server error`, !errs.length, [...new Set(errs)].join(' | ')); };
  const dialog = () => page.locator('dialog.h-dialog:not(.h-kept)[open]');
  const row = (list, text) => page.getByTestId(list).locator('tbody tr').filter({ hasText: text }).first();

  await part('people waiting', async () => {
    await go(`/waiting?business=${d.biz}`); const main = await page.locator('main').innerText();
    check(`${who} reads what a waiting chat asked`, /They wrote: Are two units free from Friday to Sunday, and what is the deposit\?/.test(main), main);
    const leads = /They wrote: Can you do it on Tuesday, and what does it cost\?/.test(main), answers = ['owner', 'admin', 'sales', 'service'].includes(who);
    check(answers ? `${who} reads what a new lead asked` : `${who} sees no new lead here`, leads === answers, main);
    const to = await row('waiting', 'They wrote').getByRole('link', { name: /^Answer/ }).getAttribute('href'); check(`${who}: the button opens that page of the business`, to.startsWith(`https://${d.biz}.example.test/staff/`), to);
    if (who === 'owner') for (const width of [375, 1440]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(300); const odd = await inspect(page, width); check(`the list reads well at ${width}`, !odd.length, odd.join('; ')); if (shots) await page.screenshot({ path: `${shots}/waiting-${width}.png` }); }
  });
  await part('shared inbox', async () => {
    await go(`/inbox?tab=work&business=${d.biz}`); const mine = row('work', d.todo);
    await mine.getByRole('button', { name: 'Take it' }).click(); const took = (a) => sent((x) => x.slug === d.biz && x.actor === id && x.action === a);
    check(`${who} takes the work of their role`, (await until(async () => (await took('todo.assign')).length)) >= 1);
    await mine.locator('b', { hasText: 'You' }).waitFor(); await mine.getByRole('button', { name: 'Close' }).click(); await dialog().waitFor(); await dialog().locator('button[type=submit]').click();
    check(`${who} closes it, and the business is told who did`, (await until(async () => (await took('todo.close')).length)) >= 1); await mine.waitFor({ state: 'detached' });
    if (d.hidden) check(`${who} does not see another role's work`, !(await page.locator('main').innerText()).includes(d.hidden));
  });
  await part('unanswered list', async () => {
    await go('/unanswered'); await page.getByTestId('un-line').locator('tbody a').first().click(); await page.waitForURL(/\/phone\?thread=/);
    await page.getByTestId('phone').waitFor(); const note = `Read by the ${who} test person`;
    // a thread with a call has the note box of the call; one with only texts has the button
    if (await page.getByRole('button', { name: 'Add a note' }).count()) { await page.getByRole('button', { name: 'Add a note' }).first().click(); await dialog().getByLabel('Note').fill(note); await dialog().locator('button[type=submit]').click(); }
    else { await page.locator('#call-note').first().fill(note); await page.getByTestId('call-save').first().click(); }
    check(`${who} opens who waits and leaves a note`, (await until(() => one(`select count(*)::int as v from hub.comms_note where staff_id = '${id}' and text = '${note}'`))) === 1);
  });
  await part('leads', async () => {
    // every brand of this role in one list: the hottest of each brand on top, and newest first stays a choice
    await go('/leads'); const list = page.getByTestId('leads').locator('tbody tr'), tops = (await list.allInnerTexts()).map((t) => (/\bHot\b/.test(t) ? 2 : /\bWarm\b/.test(t) ? 1 : 0));
    check(`${who} reads the hottest leads first`, tops[0] === 2 && tops.includes(1) && tops.includes(0) && tops.every((n, i) => !i || n <= tops[i - 1]) && (await page.getByTestId('sort-select').inputValue()) === 'given', tops.join());
    check(`${who} reads what a lead wrote`, (await page.getByTestId('lead-words').first().innerText()) === 'They wrote: Can you do it on Tuesday, and what does it cost?');
    const first = await list.first().locator('a').first().getAttribute('href'); await page.getByTestId('sort-select').selectOption('newest'); await page.waitForURL(/sort=newest/);
    check(`${who} may still read the newest first`, (await until(async () => (await list.first().locator('a').first().getAttribute('href')) !== first)) === true);
    if (who === 'owner') for (const width of [375, 1440]) { await go('/leads'); await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(300); const odd = await inspect(page, width); check(`the leads read well at ${width}`, !odd.length, odd.join('; ')); if (shots) await page.screenshot({ path: `${shots}/leads-${width}.png` }); }
    await go(`/leads?business=${d.biz}&who=none`); const r = page.getByTestId('leads').locator('tbody tr').first(); const name = (await r.locator('a').first().innerText()).trim(); await r.getByRole('button', { name: 'Take it' }).click();
    check(`${who} takes a lead, ${name}`, (await until(async () => (await sent((x) => x.slug === d.biz && x.actor === id && x.action === 'lead.assign')).length)) === 1);
  });
  await part('call helper', async () => {
    const q = `Is a ${who} key needed?`;
    if (who === 'owner' || who === 'admin') {   // the scripts are written by an Admin of that business, and everybody reads them in the pop-up
      await go('/phone'); await page.getByRole('button', { name: `${d.name} scripts` }).click(); await dialog().getByLabel(/^One situation per line/).fill('Price and dates: Ask for the address; Give the price'); await dialog().getByLabel(/^One question per line/).fill(`${q} | Yes, under the mat.`);
      await dialog().locator('button[type=submit]').click(); check(`${who} writes the script`, await until(() => one(`select count(*)::int as v from hub.business_script where business = '${d.biz}' and scripts::text like '%under the mat%'`)));
    } else check(`${who} is given no button to change a script`, (await page.goto('/phone')) && !(await page.getByRole('button', { name: /scripts$/ }).count()));
    await sql(`select app.comms_record('+15550100001', jsonb_build_object('ext_id', 'ring-${who}', 'channel', 'call', 'direction', 'in', 'number', '+1555010770${Object.keys(DOES).indexOf(who)}', 'status', 'ringing', 'at', now()))`);
    const pop = page.getByTestId('call-popup'); await pop.waitFor({ timeout: 20_000 }); const first = { owner: 'Olive', admin: 'Adam', sales: 'Sam', service: 'Sasha', finance: 'Fiona', field: 'Felix' }[who]; const say = await pop.locator('.h-call__script').first().innerText();
    check(`${who} greets with their own name and no business`, say.includes(first) && !/CleanGuys|Ajar|Zillions/.test(say), say);
    const tab = pop.getByRole('tablist', { name: 'Scripts' }).getByRole('tab', { name: d.name }); await tab.click(); await pop.getByText('Price and dates').click(); await pop.getByText('Give the price').waitFor();
    await pop.locator('#call-faq').fill('key'); await pop.getByText('Yes, under the mat.').waitFor(); check(`${who} reads the script and finds an answer`, true);
    await pop.getByRole('button', { name: 'Spoke' }).click(); await pop.locator('#call-note').fill(`Asked about the ${who} day`); await pop.getByTestId('call-save').click();
    check(`${who} keeps what came of the call`, await until(() => one(`select count(*)::int as v from hub.comms_note where staff_id = '${id}' and text like '%Asked about the ${who} day%'`)));
    await pop.getByRole('button', { name: 'Close', exact: true }).click(); await sql(`update hub.comms_event set status = 'ended', ended_at = now() where ext_id = 'ring-${who}'`);
  });
  await part('staff meeting', async () => {
    await go('/meeting'); await page.getByTestId('meeting-join').click(); await page.waitForURL(/\/meeting\/live/); await page.getByTestId('call-join').waitFor();
    const t = await (await ctx.request.post(`${BASE}/api/meet/token`, { headers: { origin: BASE }, data: { room: 'meeting' } })).json();
    check(`${who} may join the staff meeting as ${who === 'owner' || who === 'admin' ? 'presenter' : 'member'}`, /^hub-meeting-/.test(t.room ?? '') && t.role === (who === 'owner' || who === 'admin' ? 'presenter' : 'member') && t.identity === `u-${id}`, JSON.stringify(t));
  });
  await part('interviews', async () => {
    const may = who === 'owner' || who === 'admin'; await go('/hiring');
    check(`${who} ${may ? 'sees the applicants' : 'sees no applicant'}`, ((await page.locator('#stage-interview .h-list li').count()) > 0) === may);
    const r = await page.goto(`/hiring/interview/${interview}`); check(`${who} ${may ? 'opens' : 'does not open'} an interview`, may ? r.status() === 200 && (await page.getByTestId('call-join').count()) === 1 : r.status() === 404 || !(await page.getByTestId('call-join').count()), String(r.status()));
    const t = await ctx.request.post(`${BASE}/api/meet/token`, { headers: { origin: BASE }, data: { room: 'interview', candidate_id: interview } }); const j = await t.json();
    check(`${who} ${may ? 'hosts it' : 'gets no ticket for it'}`, may ? j.role === 'host' : t.status() === 403 && !j.room, JSON.stringify(j)); w.take();   // the refusal is the point
  });
  await ctx.close();
}
const steps = (await until(async () => { const x = (await (await fetch(`${CONTROL}/log`)).json()).filter((y) => y.path === '/calls/steps'); return x.length ? x : null; }, 130_000)) ?? [];
check('the business that knows the caller gets the steps of the call once, and not its transcript', steps.length === 1 && steps[0].body.phone === '+15550177761' && steps[0].body.steps.join() === 'Send the price.' && steps[0].body.summary === 'They want Friday.' && !JSON.stringify(steps).includes('private word'), JSON.stringify(steps));
check('its agent has it', (await until(() => one(`select took as v from hub.call_step c join hub.comms_event e on e.id = c.event_id where e.ext_id = 'E2E-STEPS-61'`))) === 'business');
check('a business without the route is asked again later, and nobody is alarmed', (await until(() => one(`select why as v from hub.call_step c join hub.comms_event e on e.id = c.event_id where e.ext_id = 'E2E-STEPS-62' and c.status = 'waiting'`))) === 'the business does not take them yet' && (await one(`select count(*)::int as v from hub.alert where title ilike '%steps%'`)) === 0);
{ const { ctx, page } = await signIn(browser, 'admin'); await page.goto(`/phone?thread=${await one(`select e.thread_id as v from hub.comms_event e where e.ext_id = 'E2E-STEPS-61'`)}`);
  check('the thread says who has it', (await page.getByTestId('step-note').first().innerText()) === 'The CleanGuys agent has what was agreed in this call.'); if (shots) await page.screenshot({ path: `${shots}/step-note.png` }); await ctx.close(); }
await browser.close();
console.log(`${checks} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
