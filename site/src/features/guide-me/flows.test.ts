import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkFlows } from '../../../../packages/kit/src/guide-me/check.ts';
import type { Flow } from '../../../../packages/kit/src/guide-me/engine.ts';

const SRC = join(import.meta.dirname, '..', '..');
const KIT = join(SRC, '..', '..', 'packages', 'kit', 'src');
const code = (d: string): string => readdirSync(d).map((f) => { const p = join(d, f); return statSync(p).isDirectory() ? code(p) : /\.tsx?$/.test(f) ? readFileSync(p, 'utf8') : ''; }).join('\n');
const flows = readdirSync(join(import.meta.dirname, 'flows')).map((f) => JSON.parse(readFileSync(join(import.meta.dirname, 'flows', f), 'utf8')) as Flow);

test('Guide me step files in the site: whole, and every element they name is on a live screen', () => {
  assert.deepEqual(checkFlows(flows, { who: ['admin', 'staff'], portals: ['staff'], code: code(SRC) + code(join(KIT, 'bug-report')), bases: { staff: '' } }), []);
  assert.ok(flows.length >= 2);
});
