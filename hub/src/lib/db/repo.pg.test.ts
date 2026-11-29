import { test } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';

// The hub's jsonb arguments against a real database and the real driver. `call` passes the value itself (never JSON
// text), so the driver encodes it once from the parameter type the server describes: an object arrives as an object,
// an array as an array. (The kit's adapter had this wrong before 0.1.2: it sent JSON text cast ::jsonb, which the
// driver encoded a second time.) Runs when HUB_TEST_PGURL is a superuser URL; skipped otherwise.
const admin = process.env.HUB_TEST_PGURL;
test('call() sends objects and arrays as jsonb, not as JSON strings', { skip: !admin && 'HUB_TEST_PGURL is not set' }, async () => {
  const db = `hub_jsonb_${process.pid}`;
  const root = postgres(admin!, { max: 1, onnotice: () => {} });
  await root.unsafe(`drop database if exists ${db}`);
  await root.unsafe(`create database ${db}`);
  const url = new URL(admin!); url.pathname = `/${db}`;
  const setup = postgres(url.toString(), { max: 1, onnotice: () => {} });
  await setup.unsafe(`create schema app;
    create function app.jsonb_echo(p_label text, p jsonb) returns jsonb language sql set search_path = '' as
      $$ select jsonb_build_object('label', p_label, 'type', jsonb_typeof(p), 'value', p) $$;
    create table app.jsonb_doc (id int primary key, doc jsonb not null);
    create function app.jsonb_store(p_id int, p jsonb) returns text language sql set search_path = '' as
      $$ insert into app.jsonb_doc values (p_id, p) returning jsonb_typeof(doc) $$;`);
  await setup.end();
  process.env.DATABASE_URL = url.toString();
  process.env.DB_POOL = '1';
  const { call, json, closeDb } = await import('./repo.ts');
  try {
    const obj = { business: 'x', nested: { list: [1, 'two', null], quote: 'it\'s "quoted"' } };
    const arr = [{ business: 'a', customer_id: '1' }, { business: 'b', customer_id: '2' }];
    assert.deepEqual(await call('jsonb_echo', 'o', json(obj)), { label: 'o', type: 'object', value: obj });
    assert.deepEqual(await call('jsonb_echo', 'a', json(arr)), { label: 'a', type: 'array', value: arr });
    assert.deepEqual(await call('jsonb_echo', 'e', json([])), { label: 'e', type: 'array', value: [] });
    assert.deepEqual(await call('jsonb_echo', 'n', json(null)), { label: 'n', type: 'object', value: {} });
    assert.equal(await call('jsonb_store', 1, json(obj)), 'object');
    assert.equal(await call('jsonb_store', 2, json(arr)), 'array');
  } finally {
    await closeDb();
    await root.unsafe(`drop database if exists ${db} with (force)`);
    await root.end();
  }
});
