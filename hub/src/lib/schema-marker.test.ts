import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SCHEMA_MARKER } from './schema-marker.ts';

test('SCHEMA_MARKER equals the highest migration file number, and migrations are numbered 0001 upward without gaps but the reserved one', () => {
  const dir = new URL('../../db/migrations/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) assert.match(f, /^\d{4}_[a-z0-9_]+\.sql$/, `bad migration name: ${f}`);
  const nums = files.map((f) => Number(f.slice(0, 4)));
  // 0032 to 0039 are kept for branches still open (Dec 24): a number in that range may be missing, no other may. The server
  // refuses a file numbered below an applied one, so those branches deploy before 0040.
  const missing = Array.from({ length: nums.at(-1)! }, (_, i) => i + 1).filter((n) => !nums.includes(n));
  assert.deepEqual(missing.filter((n) => n < 32 || n > 39), []);
  assert.equal(new Set(nums).size, nums.length);
  assert.equal(SCHEMA_MARKER, files.at(-1)!.slice(0, 4));
});
