import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SCHEMA_MARKER } from './schema-marker.ts';

test('SCHEMA_MARKER equals the highest migration file number, and migrations are numbered 0001 upward without gaps', () => {
  const dir = new URL('../../db/migrations/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) assert.match(f, /^\d{4}_[a-z0-9_]+\.sql$/, `bad migration name: ${f}`);
  const nums = files.map((f) => Number(f.slice(0, 4)));
  const missing = Array.from({ length: nums.at(-1)! }, (_, i) => i + 1).filter((n) => !nums.includes(n));
  assert.deepEqual(missing, []);
  assert.equal(new Set(nums).size, nums.length);
  assert.equal(SCHEMA_MARKER, files.at(-1)!.slice(0, 4));
});
