import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { boardProps, liveProps, type Board, type GlanceLook, type Live } from './model.ts';

// The phone runs a widget's drawing code by itself with nothing but the view parts, so this test does the same: the function's
// own text, in an empty context that holds only what its first lines import. A use of anything else throws here.
type Node = { type: string; props: Record<string, unknown>; children: unknown[] };
function load(file: string, name: string): (p: unknown, env: unknown) => unknown {
  const src = readFileSync(new URL(`../native-app/rn/glance/${file}`, import.meta.url), 'utf8');
  const names = [...src.matchAll(/^import \{([^}]+)\} from '@expo\/ui\/[^']+';$/gm)].flatMap((m) => m[1]!.split(',').map((x) => x.trim()));
  const body = src.slice(src.indexOf(`export const ${name} = `)).replace('export const', 'const');
  const js = ts.transpileModule(body, { fileName: file, compilerOptions: { jsx: ts.JsxEmit.React, jsxFactory: 'jsxPart', target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const scope: Record<string, unknown> = { jsxPart: (type: unknown, props: object | null, ...children: unknown[]) => (typeof type === 'function' && !(type as { part?: string }).part ? (type as (p: object) => unknown)({ ...props, children }) : { type: (type as { part: string }).part, props: props ?? {}, children: children.flat(9) }) };
  for (const n of names) scope[n] = /^[A-Z]/.test(n) ? Object.assign(() => null, { part: n }) : (...a: unknown[]) => ({ mod: n, a });
  if ('shapes' in scope) scope.shapes = new Proxy({}, { get: (_, shape) => (p: object) => ({ shape, ...p }) });
  return vm.runInNewContext(`${js}\n;${name}`, scope) as never;
}
const words = (n: unknown): string[] => (typeof n === 'string' || typeof n === 'number' ? [String(n)] : n && typeof n === 'object' ? ((n as Node).children ?? []).flatMap(words) : []);
const all = (n: unknown): Node[] => (n && typeof n === 'object' && 'type' in n ? [n as Node, ...(n as Node).children.flatMap(all)] : []);
const mods = (n: unknown, m: string) => all(n).flatMap((x) => (x.props.modifiers as Array<{ mod: string; a: unknown[] }> | undefined ?? []).filter((y) => y.mod === m).map((y) => y.a));

const colours = { bg: '#101010', card: '#202020', text: '#ffffff', dim: '#aaaaaa', brand: '#22aaaa', good: '#22aa22', warn: '#aaaa22', bad: '#aa2222' };
const look: GlanceLook = { name: 'Brand', scheme: 'brand', symbol: 'house.fill', light: { ...colours, bg: '#fefefe' }, dark: colours };
const T = Date.now();
const board: Board = { title: 'Today', path: '/jobs', lead: { value: '9:30 a.m.', label: 'Next job', icon: 'job', tone: 'brand', until: new Date(T + 3600_000).toISOString(), path: '/jobs/1' }, nothing: 'No jobs today',
  rows: [1, 2, 3].map((i) => ({ title: `Job J-${i}`, note: 'Windows', time: `${i} p.m.`, icon: 'job' as const, tone: 'quiet' as const, path: `/jobs/${i}` })) };
const FAMILIES = ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'];

test('the widget draws in every size, light and dark, with a board, with none, signed out and before the first use', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  for (const widgetFamily of FAMILIES) for (const colorScheme of ['light', 'dark']) {
    const env = { widgetFamily, colorScheme, date: new Date(T) };
    const full = Home(boardProps(board, 'in', look, new Date(T).toISOString()), env);
    assert.ok(words(full).length, widgetFamily);
    assert.equal(mods(full, 'widgetURL')[0]?.[0], 'brand://jobs', widgetFamily);
    if (widgetFamily.startsWith('system')) assert.equal((mods(full, 'containerBackground')[0]![0] as { colors: string[] }).colors[0], colorScheme === 'dark' ? '#101010' : '#fefefe');
    assert.match(words(Home(boardProps(null, 'out', look), env)).join(' '), /Sign in/, widgetFamily);
    assert.match(words(Home(boardProps(null, 'new', look), env)).join(' '), /Open/, widgetFamily);
    assert.match(words(Home(boardProps({ ...board, rows: [] }, 'in', look), env)).join(' '), /9:30/, widgetFamily === 'accessoryCircular' ? 'no room' : widgetFamily);
    if (widgetFamily === 'systemLarge') assert.deepEqual(all(full).filter((n) => n.type === 'Link').map((n) => n.props.destination), ['brand://jobs/1', 'brand://jobs/2', 'brand://jobs/3']);
  }
});

test('the card draws every part of the Lock Screen and the Dynamic Island, and one address each', () => {
  const Card = load('live-ios.tsx', 'LiveIos');
  const live: Live = { kind: 'job', id: '1', icon: 'route', title: 'Crew on the way', step: 'Job J-1', short: 'On the way', startsAt: null, endsAt: new Date(T + 600_000).toISOString(), staleAt: null, path: '/jobs/1' };
  const draw = (l: Live, env = {}) => Card(liveProps(l, look), { colorScheme: 'dark', ...env }) as Record<string, unknown>;
  const parts = draw(live);
  assert.deepEqual(Object.keys(parts), ['banner', 'bannerSmall', 'compactLeading', 'compactTrailing', 'minimal', 'expandedLeading', 'expandedTrailing', 'expandedBottom']);
  const clock = (n: unknown) => all(n).find((x) => x.props.timerInterval);
  for (const p of ['banner', 'bannerSmall', 'compactTrailing', 'expandedTrailing']) {
    const c = clock(parts[p]); assert.ok(c, `${p} has a clock`);
    assert.ok((c!.props.modifiers as Array<{ mod: string }>).some((m) => m.mod === 'frame'), `${p}: the clock has a width of its own`);
  }
  for (const [p, n] of Object.entries(parts)) assert.ok(mods(n, 'widgetURL').length <= 1, `${p}: one address at most`);
  assert.deepEqual(mods(parts.banner, 'widgetURL')[0], ['brand://jobs/1']);
  // the clock ran out, or the phone can no longer vouch for it: the word, never 0:00
  for (const p of [draw({ ...live, endsAt: new Date(T - 1000).toISOString() }), draw(live, { isStale: true })]) { assert.equal(clock(p.banner), undefined); assert.ok(words(p.compactTrailing).includes('On the way')); }
  // a job timer counts up
  const up = clock(draw({ ...live, endsAt: null, startsAt: new Date(T - 60_000).toISOString() }).banner);
  assert.equal(up!.props.countsDown, false);
  // the server's last message carries no words: nothing may throw
  assert.ok(Card({}, { colorScheme: 'dark' }));
});

test('nothing on the small and medium widget is said twice or cut: what the Simulator showed on CleanGuys', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  const row = (n: number, time: string) => ({ title: `Job CG-${n}`, note: 'Window Cleaning', time, icon: 'job' as const, tone: 'quiet' as const, path: `/jobs/${n}` });
  const site: Board = { ...board, lead: { ...board.lead, value: 'On site', label: 'Job CG-1042', until: null }, rows: [row(1042, 'Thu, Dec 24'), row(1043, 'Tomorrow'), { ...row(1, '12'), title: 'New requests', note: '' }] };
  const at = (widgetFamily: string, b = site) => words(Home(boardProps(b, 'in', look, ''), { widgetFamily, colorScheme: 'light', date: new Date(T) }));
  assert.deepEqual(at('systemSmall').slice(-2), ['Job CG-1042', 'Tomorrow Job CG-1043'], 'the next job, not the one named above it, in one text that shrinks');
  assert.ok(at('accessoryRectangular').includes('Tomorrow Job CG-1043'));
  assert.equal(at('systemSmall', { ...site, rows: site.rows.slice(0, 1) }).at(-1), 'Thu, Dec 24', 'the only job is named above: its time is enough');
  // TokenRocket's first pictures: "Thu, Dec 31 Pay invoi..." and "Pay invoice TR-..." beside its day
  const long = { ...site, rows: [{ ...row(1, 'Thu, Dec 31'), title: 'Pay invoice TR-1204-3', note: 'Due' }] };
  for (const f of ['systemSmall', 'accessoryRectangular']) assert.equal(at(f, long).at(-1), 'Pay invoice TR-1204-3', f);
  assert.ok(at('systemLarge', long).includes('Thu, Dec 31 · Due'), 'a long title has the whole line');
  const medium = at('systemMedium');
  assert.ok(medium.includes('Dec 24 · Window Cleaning') && !medium.includes('Thu, Dec 24'), 'a day stands under the title');
  assert.ok(medium.includes('12'), 'a count stays at the right');
  assert.ok(at('systemLarge').includes('Thu, Dec 24'), 'the large size has the room');
  // CleanGuys' pictures: "Mon, Dec 28 · Gutter Clea..."
  assert.ok(at('systemMedium', { ...site, rows: [{ ...row(1, 'Mon, Dec 28'), note: 'Eavestrough and gutter cleaning' }] }).includes('Mon, Dec 28'), 'a line that would be cut keeps its time');
  // "Mon, Dec 28 · Pressure Washi...": the weekday goes before the service's name does, and a short line keeps it
  for (const [note, line] of [['Pressure Washing', 'Dec 28 · Pressure Washing'], ['Snow Removal', 'Mon, Dec 28 · Snow Removal']] as const) assert.ok(at('systemMedium', { ...site, rows: [{ ...row(1, 'Mon, Dec 28'), note }] }).includes(line), line);
  // "12:41 AM" stood beside "6:51 p.m."
  for (const [h, m, said] of [[0, 41, '12:41 a.m.'], [12, 5, '12:05 p.m.'], [18, 51, '6:51 p.m.']] as const) {
    const read = new Date(2026, 11, 26, h, m);
    assert.ok(words(Home(boardProps(site, 'in', look, read.toISOString()), { widgetFamily: 'systemLarge', colorScheme: 'light', date: read })).includes(said), said);
  }
  // on the first pictures the large widget was the medium one's small words with the lower half empty
  const large = Home(boardProps(site, 'in', look, ''), { widgetFamily: 'systemLarge', colorScheme: 'light', date: new Date(T) });
  assert.ok((mods(large, 'frame') as Array<[{ width: number }]>).filter(([f]) => f.width === 32).length === 3, 'larger rows');
});

test('photos: beside the first thing and on the rows, never on the Lock Screen, and an icon where one is missing', () => {
  const Home = load('home-ios.tsx', 'HomeIos'), Droid = load('home-android.tsx', 'HomeAndroid');
  const withPics: Board = { ...board, lead: { ...board.lead, pic: '/media/a.jpg' }, rows: board.rows.map((r, i) => ({ ...r, pic: ['/media/a.jpg', '/media/b.jpg', '/media/gone.jpg'][i] })) };
  const pics = { '/media/a.jpg': 'data:a', '/media/b.jpg': 'data:b' };
  const shown = (widgetFamily: string, b: Board = withPics, env = {}) => [...all(Home(boardProps(b, 'in', look, '', pics), { widgetFamily, colorScheme: 'light', date: new Date(T), ...env })).filter((n) => n.props.uiImage).map((n) => n.props.uiImage)];
  assert.deepEqual(shown('systemSmall'), ['data:a']);
  assert.deepEqual(shown('systemMedium'), ['data:a', 'data:b']);
  assert.deepEqual(shown('systemLarge'), ['data:a', 'data:a', 'data:b']);
  assert.deepEqual(shown('systemMedium', { ...withPics, rows: withPics.rows.slice(0, 1) }), ['data:a'], 'one row: one large photo, not the same one twice');
  assert.deepEqual(shown('systemMedium', { ...withPics, rows: [] }), ['data:a']);
  for (const f of FAMILIES.filter((x) => x.startsWith('accessory'))) assert.deepEqual(shown(f), [], f);
  const droid = all(Droid(boardProps(withPics, 'in', look, '', { '/media/b.jpg': 'file:///b' }), {})).filter((n) => n.type === 'Image');
  assert.deepEqual(droid.map((n) => (n.props.source as { uri: string }).uri), ['file:///b']);
  // what a widget of an older version left behind has no pictures at all
  const { pics: _, ...old } = boardProps(withPics, 'in', look);
  assert.ok(words(Home(old, { widgetFamily: 'systemLarge' })).length); assert.ok(words(Droid(old, {})).length);
});

test('a tinted Home Screen: no solid shape behind a word or an icon', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  for (const widgetFamily of ['systemSmall', 'systemMedium', 'systemLarge']) {
    const n = Home(boardProps(board, 'in', look, ''), { widgetFamily, colorScheme: 'light', widgetRenderingMode: 'accented', date: new Date(T) });
    const solid = [...all(n).filter((x) => x.type === 'Circle').flatMap((x) => mods({ ...x, children: [] }, 'foregroundStyle')), ...mods(n, 'background')].map((a) => a[0] as string);
    assert.ok(solid.every((c) => /^#[0-9A-F]{8}$/i.test(c)), solid.join());
  }
});

test('Edit Widget: the picked board is drawn, Automatic or a choice the person lost draws the first one', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  const late: Board = { ...board, title: 'Late jobs', path: '/late', lead: { ...board.lead, value: '4', label: 'Late', until: null } };
  const at = (show: string | undefined, widgetFamily = 'systemSmall') => Home(boardProps(board, 'in', look, '', {}, [{ name: 'Late jobs', board: late }]), { widgetFamily, colorScheme: 'light', date: new Date(T), configuration: { show } });
  for (const f of FAMILIES) assert.equal(mods(at('Late jobs', f), 'widgetURL')[0]?.[0], 'brand://late', f);
  for (const show of [undefined, 'Automatic', 'Gone']) assert.equal(mods(at(show), 'widgetURL')[0]?.[0], 'brand://jobs', String(show));
  assert.match(words(Home(boardProps(null, 'out', look), { widgetFamily: 'systemSmall', configuration: { show: 'Late jobs' } })).join(' '), /Sign in/);
});

test('the chip stands on the Home Screen sizes only, see-through on a tinted one', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  const draw = (widgetFamily: string, env = {}) => Home(boardProps({ ...board, chip: { text: '2 late', tone: 'bad' } }, 'in', look, ''), { widgetFamily, colorScheme: 'light', date: new Date(T), ...env });
  for (const f of FAMILIES) assert.equal(words(draw(f)).filter((w) => w === '2 late').length, f.startsWith('system') ? 1 : 0, f);
  assert.ok(!mods(draw('systemSmall', { widgetRenderingMode: 'accented' }), 'background').some(([c]) => c === colours.bad));
});

test('the small widget: the chip keeps its words, a long title or a photo gives way or the chip is left out', () => {
  const Home = load('home-ios.tsx', 'HomeIos');
  const small = (title: string, text: string, pics = {}, lead = board.lead) => words(Home(boardProps({ ...board, title, lead, chip: { text, tone: 'warn' } }, 'in', look, '', pics), { widgetFamily: 'systemSmall', colorScheme: 'light', date: new Date(T) }));
  assert.ok(small('Team', 'Approve 2').includes('Team') && small('Team', 'Approve 2').includes('Approve 2'));
  assert.ok(small('Ajar today', '2 late').includes('Ajar today'));
  // seen on an iPhone as "Your..." beside the chip
  assert.ok(!small('Your jobs', 'New job').includes('Your jobs') && small('Your jobs', 'New job').includes('New job'));
  assert.ok(!small('Your bookings', 'Approve 2').includes('Your bookings') && small('Your bookings', 'Approve 2').includes('Approve 2'));
  const pic = { ...board.lead, pic: '/media/a.jpg' }, pics = { '/media/a.jpg': 'data:a' };
  assert.ok(small('Team', '1 waiting', pics, pic).includes('1 waiting')); assert.ok(!small('Team', '12 to approve', pics, pic).includes('12 to approve'));
});

test('a picture stands on a light plate on a dark card, and on nothing in light or on a tinted Home Screen', () => {
  const Home = load('home-ios.tsx', 'HomeIos'), pic = { ...board.lead, pic: '/garment/hoodie.png' }, pics = { '/garment/hoodie.png': 'data:a' };
  for (const widgetFamily of ['systemSmall', 'systemMedium', 'systemLarge']) {
    // the medium size shows the big picture only when there is no list
    const props = boardProps({ ...board, lead: pic, rows: widgetFamily === 'systemMedium' ? [] : board.rows }, 'in', look, '', pics);
    const plates = (env: object) => all(Home(props, { widgetFamily, date: new Date(T), ...env })).filter((n) => n.props.uiImage).flatMap((n) => mods({ ...n, children: [] }, 'background'));
    assert.equal(plates({ colorScheme: 'dark' }).length, 1, widgetFamily);
    assert.equal(plates({ colorScheme: 'light' }).length + plates({ colorScheme: 'dark', widgetRenderingMode: 'accented' }).length, 0, widgetFamily);
  }
});

test('the Android widget draws with a board, with none and signed out', () => {
  const Home = load('home-android.tsx', 'HomeAndroid');
  const full = Home(boardProps(board, 'in', look, ''), { colorScheme: 'light' });
  assert.deepEqual(words(full).slice(0, 3), ['Today', '9:30 a.m.', 'Next job']);
  assert.deepEqual(mods(full, 'openURL').map((a) => a[0]), ['brand://jobs', 'brand://jobs/1', 'brand://jobs/2', 'brand://jobs/3']);
  assert.match(words(Home(boardProps(null, 'out', look), {})).join(' '), /Sign in/);
  assert.match(words(Home(boardProps({ ...board, rows: [] }, 'in', look), {})).join(' '), /No jobs today/);
});
