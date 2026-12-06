// REQ-078: brands install the kit from a kit-vX.Y.Z tag that holds src/ and the built dist/. Every export must name a
// source file that exists, and every compiled export must point at the dist file tsc writes for it, so a brand never
// meets a missing module after a version bump. With dist/ built (scripts/kit-release.sh builds first) the dist files are
// checked too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

test('every bin exists and no file in bin/ imports TypeScript statically (brands run them from node_modules)', () => {
  for (const [name, file] of Object.entries(pkg.bin)) assert.ok(existsSync(join(root, file)), `${name}: ${file} is missing`);
  for (const f of readdirSync(join(root, 'bin'))) {
    const s = readFileSync(join(root, 'bin', f), 'utf8');
    assert.ok(!/^import [^;]*from '\.\.\/src\/[^']*\.tsx?';/m.test(s), `bin/${f}: a static import of ../src/*.ts fails under node_modules; load dist when installed`);
  }
});

test('with dist built, every non-test source file has its compiled file (the ./src/*.ts pattern points there)', { skip: !built }, () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const f of walk(join(root, 'src')).filter((x) => /\.tsx?$/.test(x) && !/\.test\.tsx?$|\.d\.ts$/.test(x))) {
    const out = f.replace(join(root, 'src'), join(root, 'dist')).replace(/\.tsx?$/, '.js');
    assert.ok(existsSync(out), `${f} has no ${out}`);
  }
});
