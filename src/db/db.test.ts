import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callSql, createRepo, jsonb, sharedRead, sharedVersion, clearSharedReads, DbError, type SqlClient } from './repo.ts';
import { jsonbSafe } from './postgres.ts';
import { createDoor, DOOR_CALLS, type RequestCache } from './door.ts';
import { friendlyDbError, isRawDbError, maskPersonal, registerConstraints, friendlyText } from './friendly.ts';
import { refusalMessage, NO_WORDS } from './refusal.ts';

test('callSql builds named arguments, casts objects to jsonb and refuses bad names', () => {
  const c = callSql('app', 'door', { p_staff: 'u1', p: { a: 1 }, p_list: [1, 2] });
  assert.equal(c.text, 'select app.door(p_staff => $1, p => $2::text::jsonb, p_list => $3) as r');
  assert.deepEqual(c.params, ['u1', '{"a":1}', [1, 2]]);
  // an array meant as jsonb is wrapped; the text cast keeps the driver from encoding the JSON a second time
  const j = callSql('app', 'f', { p_rows: jsonb([{ a: 1 }, 2]), p_none: jsonb(null), p_when: new Date(0) });
  assert.equal(j.text, 'select app.f(p_rows => $1::text::jsonb, p_none => $2::text::jsonb, p_when => $3) as r');
  assert.deepEqual(j.params.slice(0, 2), ['[{"a":1},2]', 'null']);
  // the driver adapter: `$n::jsonb` goes as text, encoded once (a string there is JSON text already)
  assert.deepEqual(jsonbSafe('select f($1::jsonb, $2, $3::jsonb, $4::jsonb, $5)', [{ a: 1 }, 'x', '{"b":2}', [1, 2], jsonb([3])]),
    { text: 'select f($1::text::jsonb, $2, $3::text::jsonb, $4::text::jsonb, $5)', params: ['{"a":1}', 'x', '{"b":2}', '[1,2]', [3]] });
  assert.equal(jsonbSafe('select $1::text::jsonb, $10::jsonb', ['{}']).text, 'select $1::text::jsonb, $10::text::jsonb');
  assert.throws(() => callSql('app', 'door; drop table x', {}), DbError);
  assert.throws(() => callSql('app', 'door', { 'p_a) --': 1 }), DbError);
});

test('the door passes the staff id and aal, caches reads only when given a cache, and refuses unknown calls', async () => {
  const seen: unknown[] = [];
  const sql = { async query(text: string, params?: readonly unknown[]) { seen.push([text, params]); return [{ r: { ok: true } }]; } } as unknown as SqlClient;
  const door = createDoor(createRepo(sql));
  assert.deepEqual(await door({ id: 'u1', aal: 'aal2' }, 'ops_do', 'todo.close', { id: 5 }), { ok: true });
  assert.match(String((seen[0] as unknown[])[0]), /^select app\.door\(/);
  assert.deepEqual((seen[0] as unknown[][])[1], ['u1', 'aal2', 'ops_do', 'todo.close', '{"id":5}']);
  await assert.rejects(() => door({ id: 'u1', aal: null }, 'sql_do' as never, null));
  assert.equal(DOOR_CALLS.length, 6);
  // a request cache collapses a repeated read
  const memo = ((fn: (...a: unknown[]) => Promise<unknown>) => { const m = new Map<string, Promise<unknown>>(); return (...a: unknown[]) => { const k = JSON.stringify(a); if (!m.has(k)) m.set(k, fn(...a)); return m.get(k)!; }; }) as unknown as RequestCache;
  const door2 = createDoor(createRepo(sql), { cache: memo });
  seen.length = 0;
  await door2({ id: 'u1', aal: 'aal2' }, 'admin_read', 'x'); await door2({ id: 'u1', aal: 'aal2' }, 'admin_read', 'x');
  await door2({ id: 'u1', aal: 'aal2' }, 'admin_do', 'x'); await door2({ id: 'u1', aal: 'aal2' }, 'admin_do', 'x');
  assert.equal(seen.length, 3, 'one read, two writes');
});

test('raw database errors become plain sentences with a reference; written refusals pass through', async () => {
  const sql = { async query() { throw Object.assign(new Error('duplicate key value violates unique constraint "x_key" for a@b.test'), { code: '23505' }); } } as unknown as SqlClient;
  const logged: string[] = []; const orig = console.error; console.error = (m: string) => logged.push(m);
  try {
    await assert.rejects(() => createRepo(sql).rpc('f'), (e: Error) => e instanceof DbError && /already recorded/.test(e.message) && /E-[0-9A-Z]{6}/.test(e.message));
  } finally { console.error = orig; }
  assert.ok(logged[0] && !logged[0].includes('a@b.test'), 'personal data masked in the log');
  const written = new Error('Enter the e-Transfer reference number');
  assert.equal(isRawDbError(written), false);
  assert.equal(friendlyDbError(written), written);
  assert.equal(maskPersonal('call +1 416 555 0142 or a@b.test'), 'call [number] or [email]');
  registerConstraints({ orders_total_check: 'The total cannot be negative.' });
  assert.match(friendlyText({ message: 'violates check constraint "orders_total_check"' }, 'E-1'), /total cannot be negative/);
  assert.equal(refusalMessage(new Error('ERROR: Not allowed')), 'Not allowed');
  assert.equal(refusalMessage(new Error('')), NO_WORDS);
});

test('sharedRead: one load for concurrent callers, fresh for 5 minutes, last good copy when the database errors', async () => {
  clearSharedReads();
  let calls = 0; const t0 = 1_000_000;
  const ok = async () => ({ n: ++calls });
  const [a, b] = await Promise.all([sharedRead('k', ok, t0), sharedRead('k', ok, t0)]);
  assert.deepEqual(a, b); assert.equal(calls, 1);
  assert.deepEqual(await sharedRead('k', ok, t0 + 60_000), { n: 1 });
  const boom = async () => { throw new Error('down'); };
  await sharedRead('k', boom, t0 + 6 * 60_000);          // stale: serves the old value and refreshes in the background
  assert.deepEqual(await sharedRead('k', boom, t0 + 7 * 60_000), { n: 1 }, 'last good copy');
  await assert.rejects(() => sharedRead('never', boom, t0));
});

test('an Admin save clears the shared reads: the next one is fresh, a load begun before it is not kept, an outage serves the last good copy', async () => {
  let n = 0;
  const load = async () => ++n, sql = { query: async () => [{ r: null }] } as unknown as SqlClient, door = createDoor(createRepo(sql)), me = { id: 'u1', aal: 'aal2' as const };
  assert.equal(await sharedRead('s', load), 1);
  await door(me, 'staff_read', 'leads');
  assert.equal(await sharedRead('s', load), 1, 'a read clears nothing');
  const v = sharedVersion();
  await door(me, 'admin_do', 'setting_set');
  assert.equal(sharedVersion(), v + 1);
  assert.equal(await sharedRead('s', load), 2);
  // a load that began before the save answers its own caller only
  clearSharedReads();
  let old!: (x: number) => void;
  const slow = sharedRead('s', () => new Promise<number>((r) => { old = r; }));
  clearSharedReads();
  const fresh = sharedRead('s', load);
  old(99);
  assert.deepEqual([await slow, await fresh, await sharedRead('s', load)], [99, 3, 3]);
  clearSharedReads();
  assert.equal(await sharedRead('s', async () => { throw new Error('down'); }), 3);
  assert.equal(await sharedRead('s', load), 3, 'served at once, refreshed behind it');
  assert.equal(await sharedRead('s', load), 4);
  const bad = createDoor(createRepo({ query: async () => { throw new Error('no'); } } as unknown as SqlClient)), w = sharedVersion();
  await assert.rejects(() => bad(me, 'admin_do', 'setting_set'));
  assert.equal(sharedVersion(), w, 'a refused save clears nothing');
});
