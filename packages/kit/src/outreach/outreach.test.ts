import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readContactPage } from './check.ts';
import { factLines, factsOf, kindStep, outreachRows, type OutreachData, type OutreachKind } from './model.ts';
import { outreachAction, outreachEmail, runOutreach, type OutreachDeps } from './server.ts';

// a letter goes only to an address a business published, on a page that does not refuse such email
const want = { email: 'news@sample-weekly.test', organization: 'The Sample Weekly Inc.' };
test('the address counts only where a visitor sees it', () => {
  assert.deepEqual(readContactPage('<title>Sample Weekly</title><p>Tips: <a href="mailto:News@sample-weekly.test?subject=Hi">write to us</a></p>', want), { shown: true, named: true, person: false, refuses: null });
  assert.equal(readContactPage('<p>news&#64;sample-weekly.test</p>', want).shown, true);
  assert.equal(readContactPage('<p>news@<b>sample-weekly.test</b></p>', want).shown, true);
  assert.equal(readContactPage('<!-- news@sample-weekly.test --><script>var a="news@sample-weekly.test"</script><p>Call us</p>', want).shown, false);
  assert.equal(readContactPage('<p>oldnews@sample-weekly.test and news@sample-weekly.test.example</p>', want).shown, false);
  const hex = '01' + [...want.email].map((c) => (c.charCodeAt(0) ^ 1).toString(16).padStart(2, '0')).join('');
  assert.equal(readContactPage(`<a href="/cdn-cgi/l/email-protection" data-cfemail="${hex}">[email protected]</a>`, want).shown, true);
});
test('a page made to be slow is read in one pass', () => {
  for (const part of ['<', '<!--', '<script ', 'href="mailto:', '<title', 'do not ', 'no ', 'a@']) {
    const t = performance.now(); readContactPage(part.repeat(200_000), want);
    assert.ok(performance.now() - t < 2000, part);
  }
});
test('a page that refuses such email stops the letter', () => {
  for (const t of ['No solicitation please.', 'Please do not send unsolicited marketing emails.', 'We do not accept guest posts.', 'Unsolicited emails will be deleted.', 'We don’t accept unsolicited pitches', 'We do not accept\nunsolicited emails', 'The editor doesn\'t accept press releases.', 'No solicitors', 'This address is not for sales or marketing messages',
    'Pas de sollicitation', 'Veuillez ne pas envoyer de courriels publicitaires', 'Aucune sollicitation'])
    assert.ok(readContactPage(`<p>news@sample-weekly.test</p><p>${t}</p>`, want).refuses, t);
  for (const t of ['Send us your press release.', 'We accept guest posts.', 'Do not contact us about delivery before noon.', 'Ne pas utiliser pour une urgence'])
    assert.equal(readContactPage(`<p>${t}</p>`, want).refuses, null, t);
});
test('the page must name the business, and the person when one is given', () => {
  assert.equal(readContactPage('<title>Members of our club</title><p>news@sample-weekly.test</p>', want).named, false);
  assert.deepEqual([null, 'Sam Jones', 'Kim Lee'].map((person) => readContactPage('<h1>Sample Weekly</h1><p>Sam Jones, editor: news@sample-weekly.test</p>', { ...want, person }).person), [false, true, false]);
});

const brand = { name: 'Tent & Co', legal_name: 'Sample Tents Inc.', site: 'https://tents.test', address: '1 Sample Street,\nToronto, ON M5V 0A1' };
const letter = { id: 'm1', to: 'news@alpha.test', organization: 'Alpha & Sons', subject: 'Tents', body: 'Hello,\n\n<b>We</b> lend tents:\nhttps://tents.test/about.\n\nTent & Co', reason: 'Alpha & Sons shows this address on its website' };
test('every letter shows who we are, where, why and how to stop it, and holds no live markup of a stranger', () => {
  const m = outreachEmail({ accent: 'red;x' }, brand, letter, 'https://tents.test/u?a=1&t=2');
  for (const s of ['Tent &amp; Co, Sample Tents Inc.', '1 Sample Street, Toronto, ON M5V 0A1', 'Alpha &amp; Sons shows this address', 'href="https://tents.test/u?a=1&amp;t=2"', '&lt;b&gt;We', 'href="https://tents.test/about"']) assert.ok(m.html.includes(s), s);
  for (const s of ['Sample Tents Inc.', '1 Sample Street, Toronto', 'Alpha & Sons shows this address', 'Unsubscribe: https://tents.test/u?a=1&t=2']) assert.ok(m.text.includes(s), s);
  assert.ok(!m.html.includes('red;x'));
});
test('one tick: an unreadable page is a try, a private address is never read, and one failed letter does not hold up the next', async () => {
  const checked: Array<Record<string, unknown>> = [], queued: string[] = [];
  const due = [{ id: '1', url: 'https://sample-weekly.test/contact', ...want, person: null }, { id: '2', url: 'https://down.test', ...want, person: null }, { id: '3', url: 'https://sample-weekly.test/file.pdf', ...want, person: null }];
  const d: OutreachDeps = { look: { accent: '#111' }, userAgent: 'Test/1.0', unsubscribeUrl: (e) => { if (e === 'bad@alpha.test') throw new Error('no link'); return 'https://tents.test/u'; },
    db: { due: async () => due, checked: async (p) => { checked.push(p); }, run: async () => ({ brand, letters: [{ ...letter, id: 'bad', to: 'bad@alpha.test' }, letter] }), queue: async (p) => { queued.push(String(p.id)); return true; } },
    fetchPage: async (url) => { if (url.includes('down')) throw new Error('no answer'); return { url, status: 200, type: url.endsWith('pdf') ? 'application/pdf' : 'text/html', body: '<title>Sample Weekly</title>news@sample-weekly.test' }; } };
  const log = console.error; console.error = () => {};
  try { assert.deepEqual(await runOutreach(d), { checked: 3, queued: 1, failed: 1 }); } finally { console.error = log; }
  assert.deepEqual(checked.map((c) => [c.id, c.read, c.shown]), [['1', true, true], ['2', false, undefined], ['3', false, undefined]]);
  assert.deepEqual(queued, ['m1']);
  // without fetchPage the guarded reader is used: an address inside our network is refused before any connection
  checked.length = 0;
  await runOutreach({ ...d, fetchPage: undefined, db: { ...d.db, due: async () => ['http://127.0.0.1/', 'http://localhost/', 'http://10.0.0.5/x', 'ftp://a.test/', 'https://a.test:8443/'].map((url, i) => ({ ...due[0]!, id: String(i), url })), run: async () => null } });
  assert.deepEqual(checked.map((c) => c.read), [false, false, false, false, false]);
});
test('the page route passes only known fields and shows only words meant for people', async () => {
  let got: unknown;
  const d = { read: async () => ({}), save: async (p: unknown) => { got = p; return {}; }, settings: async () => { throw Object.assign(new Error('Read the sample letter first'), { code: '22023' }); } };
  await outreachAction(d, { action: 'record', id: 'x', outcome: 'note', note: 'n', email: 'new@else.test' });
  assert.deepEqual(got, { id: 'x', outcome: 'note', note: 'n' });
  assert.deepEqual(await outreachAction(d, { action: 'settings', kind: 'press', enabled: true }), { ok: false, error: 'Read the sample letter first' });
});
const kind = { kind: 'press', label: 'Press', enabled: false, stopped_reason: null, needs_story: true, seen: false, ready: 1, sent: 0, replied: 0, published: 0, daily_max: 5 } as unknown as OutreachKind;
test('a kind asks for one thing at a time: the address, the article, the sample, the switch', () => {
  const d = { ready: false, stories: [] as OutreachData['stories'] }, on = [{ is_active: true }] as OutreachData['stories'];
  assert.deepEqual([kindStep(d, kind), kindStep({ ready: true, stories: [] }, kind), kindStep({ ready: true, stories: on }, kind), kindStep({ ready: true, stories: on }, { ...kind, seen: true }), kindStep(d, { ...kind, enabled: true })], ['address', 'story', 'read', 'switch on', 'on']);
  assert.equal(outreachRows({ ...d, kinds: [kind], contacts: [], settings: {} } as unknown as OutreachData, '/admin/outreach')[0]!.badge, 'Off');
});
test('facts go to lines and back', () => {
  const f = [{ say: 'We lend tents => really', page: '/about' }];
  assert.deepEqual(factsOf(factLines(f)), f);
  assert.equal(factsOf('no page')[0]!.page, '');
});
test('each letter of the seeds says its facts with a page of the site, and no long dash or the word for costing nothing', () => {
  const dir = join(import.meta.dirname, 'seeds');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql'));
  assert.equal(files.length, 8);
  for (const f of files) assert.ok(!/[\u2013\u2014]|\bfree\b/i.test(readFileSync(join(dir, f), 'utf8')), f);
});
