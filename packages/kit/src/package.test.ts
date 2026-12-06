// REQ-078: brands install the kit from a kit-vX.Y.Z tag that holds src/ and the built dist/. Every export must name a
// source file that exists, and every compiled export must point at the dist file tsc writes for it, so a brand never
// meets a missing module after a version bump. With dist/ built (scripts/kit-release.sh builds first) the dist files are
// checked too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { exports: Record<string, string | { types: string; default: string }>; bin: Record<string, string> };
const built = existsSync(join(root, 'dist'));

test('every export names a source file, and compiled exports map src/x.ts(x) to dist/x.js', () => {
  for (const [key, v] of Object.entries(pkg.exports)) {
    if (key.includes('*')) continue;
    if (typeof v === 'string') { assert.ok(existsSync(join(root, v)), `${key}: ${v} is missing`); continue; }
    assert.ok(existsSync(join(root, v.types)), `${key}: ${v.types} is missing`);
    assert.equal(v.default, v.types.replace(/^\.\/src\//, './dist/').replace(/\.tsx?$/, '.js'), `${key}: default must be the compiled file`);
    if (built) assert.ok(existsSync(join(root, v.default)), `${key}: ${v.default} was not built`);
  }
});

test('every bin exists and no bin imports TypeScript from an installed kit', () => {
  for (const [name, file] of Object.entries(pkg.bin)) {
    assert.ok(existsSync(join(root, file)), `${name}: ${file} is missing`);
    const s = readFileSync(join(root, file), 'utf8');
    assert.ok(!/^import .* from '\.\.\/src\/.*\.ts';$/m.test(s), `${name}: a static import of ../src/*.ts fails under node_modules; load dist when installed`);
  }
});
