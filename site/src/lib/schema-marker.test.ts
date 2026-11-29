import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SCHEMA_MARKER } from './schema-marker.ts';

const dir = path.join(import.meta.dirname, '../../db/migrations');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

test('the schema marker equals the newest migration', () => {
  assert.equal(SCHEMA_MARKER, files.at(-1)!.slice(0, 4));
});
test('migrations are numbered without gaps, named NNNN_lower_snake.sql, and each writes its own number', () => {
  files.forEach((f, i) => {
    assert.match(f, /^\d{4}_[a-z0-9_]+\.sql$/);
    assert.equal(Number(f.slice(0, 4)), i + 1);
    const sql = readFileSync(path.join(dir, f), 'utf8');
    if (i > 0) assert.ok(sql.includes(`update app.schema_marker set version = ${i + 1},`), `${f} does not end by writing version ${i + 1}`);
  });
});
