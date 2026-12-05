// node --test agents/agent.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildKnowledge, academySections } from './knowledge.mjs';
import { parseResult, parseAnswers, grade } from './agent.mjs';

function brand(root, name, { academy = true, spec = true } = {}) {
  const d = join(root, name);
  mkdirSync(join(d, 'docs/academy/sections'), { recursive: true }); mkdirSync(join(d, 'docs/owner'), { recursive: true });
  if (academy) {
    writeFileSync(join(d, 'docs/academy/paths.json'), JSON.stringify({ paths: [{ code: 'sales', sections: ['a', 'b'] }, { code: 'finance', sections: ['c'] }] }));
    writeFileSync(join(d, 'docs/academy/sections/a.json'), JSON.stringify({ slug: 'a', title: 'A', lessons: [{ title: 'L1', scenes: [{ caption: 'Say hello', points: ['Be kind'] }] }], questions: [{ prompt: 'Q?', options: ['x', 'y', 'z'], answer: 1, joke: 2 }] }));
    writeFileSync(join(d, 'docs/academy/sections/b.json'), JSON.stringify({ slug: 'b', title: 'B', lessons: [], questions: [] }));
    writeFileSync(join(d, 'docs/academy/sections/c.json'), JSON.stringify({ slug: 'c', title: 'C', lessons: [], questions: [{ prompt: 'F?', options: ['p', 'q'], answer: 0 }] }));
  }
  if (spec) { writeFileSync(join(d, 'docs/owner/master-spec.md'), '# Spec\nSecret plan.'); writeFileSync(join(d, 'docs/owner/requirements.md'), '### REQ-1 Thing\n- Status: done\n- Rule: be kind\n- Done when: kind'); }
}

test('a role gets the sections of its paths, once, with a hash that changes with the content', () => {
  const root = mkdtempSync(join(tmpdir(), 'ag-')); brand(root, 'one');
  const s = academySections(join(root, 'one'), ['sales']);
  assert.deepEqual(s.map((x) => x.slug), ['a', 'b']);
  const k1 = buildKnowledge({ root, brands: [{ slug: 'one', dirs: ['one'], name: 'One' }], role: 'line', rolePaths: ['sales'], outDir: join(root, 'k') });
  assert.equal(k1.sections.length, 2);
  assert.equal(k1.sections.find((x) => x.section === 'b').quiz, false, 'a section without questions has no quiz');
  writeFileSync(join(root, 'one/docs/academy/sections/a.json'), JSON.stringify({ slug: 'a', title: 'A', lessons: [{ title: 'L1', scenes: [{ caption: 'Changed' }] }], questions: [{ prompt: 'Q?', options: ['x', 'y'], answer: 1 }] }));
  const k2 = buildKnowledge({ root, brands: [{ slug: 'one', dirs: ['one'], name: 'One' }], role: 'line', rolePaths: ['sales'], outDir: join(root, 'k') });
  assert.notEqual(k1.sections[0].hash, k2.sections[0].hash);
  assert.match(k1.handbook, /Say hello/);
  assert.ok(existsSync(join(root, 'k/one/master-spec.md')) && readFileSync(join(root, 'k/one/owner-rules.md'), 'utf8').includes('Rule: be kind'));
  rmSync(root, { recursive: true, force: true });
});

test('a business with no academy is handbook only; one with nothing is missing', () => {
  const root = mkdtempSync(join(tmpdir(), 'ag-')); brand(root, 'two', { academy: false }); mkdirSync(join(root, 'three'));
  const k = buildKnowledge({ root, brands: [{ slug: 'two', dirs: ['two'], name: 'Two' }, { slug: 'three', dirs: ['three'], name: 'Three' }, { slug: 'four', dirs: ['nope'], name: 'Four' }], role: 'admin', rolePaths: ['admin'], outDir: join(root, 'k') });
  assert.deepEqual(k.sections.map((x) => [x.business, x.section, x.quiz]), [['two', 'handbook', false]]);
  assert.deepEqual(k.missing.sort(), ['four', 'three']);
  rmSync(root, { recursive: true, force: true });
});

test('grading counts the right option only and parses the last line', () => {
  const qs = [{ answer: 1 }, { answer: 0 }, { answer: 2 }];
  assert.deepEqual(grade(qs, { 1: 1, 2: 0, 3: 0 }), { right: 2, total: 3, bps: 6667 });
  assert.equal(grade([], {}).bps, 10000);
  assert.deepEqual(parseAnswers('ok\nANSWERS {"1":1,"2":0}'), { 1: 1, 2: 0 });
  assert.equal(parseAnswers('no line'), null);
  assert.equal(parseResult('RESULT {"result":"done","summary":"ok","note":"Draft: hi","business":"zillions"}').business, 'zillions');
  assert.equal(parseResult('nothing').result, 'failed');
  assert.equal(parseResult(JSON.stringify({ result: 'x\nRESULT {"result":"maybe"}' })).result, 'failed');
});

test('the real brand repos next to this one build, when they are there', (t) => {
  const root = join(import.meta.dirname, '..', '..');
  const brands = JSON.parse(readFileSync(join(import.meta.dirname, 'brands.json'), 'utf8')).brands.filter((b) => b.dirs.some((d) => existsSync(join(root, d, 'docs/academy'))));
  if (!brands.length) return t.skip('brand repos not cloned here');
  const k = buildKnowledge({ root, brands, role: 'line', rolePaths: ['support', 'dispatch', 'intake', 'sales'], outDir: join(tmpdir(), 'ag-real') });
  assert.ok(k.sections.some((s) => s.quiz) && k.handbook.length > 1000);
  for (const s of k.sections.filter((x) => x.quiz)) for (const q of s.questions) assert.ok(Number.isInteger(q.answer) && q.answer < q.options.length);
});
