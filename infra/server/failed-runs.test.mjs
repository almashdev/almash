import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faults, line } from './failed-runs.mjs';

let n = 0;
const run = (at, conclusion, more = {}) => ({ id: ++n, name: 'catalog', display_title: 'catalog', path: '.github/workflows/catalog.yml', event: 'schedule', head_branch: 'main', status: 'completed', created_at: `2027-01-0${at}T12:00:00Z`, conclusion, html_url: 'https://x.test/run', ...more });
const names = (runs) => faults('o/shop', runs, 'main', new Date('2027-01-02T18:00:00Z')).map((f) => `${f.name} ${f.times}`);

test('a job that still fails is one line, however often it failed', () => {
  const f = faults('o/shop', [run(1, 'success'), run(2, 'failure'), run(3, 'timed_out'), run(4, 'cancelled')], 'main');
  assert.deepEqual(f.map((x) => [x.times, x.since]), [[2, '2027-01-02T12:00:00Z']]);
  assert.equal(line(f[0]), 'shop: catalog failed 2 times, since January 2 at 7:00 a.m.: https://x.test/run');
});
test('a job that passed again is no fault', () => assert.deepEqual(names([run(1, 'failure'), run(2, 'success')]), []));
test('checks of a pull request, branches and picture tools are not for the owner', () => assert.deepEqual(names([
  run(1, 'failure', { event: 'pull_request', head_branch: 'claude/x', path: '.github/workflows/ci.yml' }),
  run(1, 'failure', { event: 'push', head_branch: 'claude/x', path: '.github/workflows/infra.yml' }),
  run(1, 'failure', { event: 'workflow_dispatch', path: '.github/workflows/simulator-look.yml' })]), []));
test('a release and each server job stand on their own, and are told for one day', () => {
  const job = (at, c, t) => run(at, c, { event: 'workflow_dispatch', path: '.github/workflows/server-job.yml', display_title: t });
  assert.deepEqual(names([job(1, 'failure', 'server-job a'), job(2, 'success', 'server-job b'), job(2, 'failure', 'server-job c'), run(2, 'failure', { event: 'workflow_dispatch', path: '.github/workflows/ci.yml', display_title: 'ci' })]).sort(), ['ci 1', 'server-job c 1']);
});
test('a nightly job started on the live branch is one job with its old schedule, whichever train it ran on', () => {
  const live = (at, c, train) => run(at, c, { event: 'workflow_dispatch', head_branch: `release/${train}`, display_title: `run ${train}` });
  assert.deepEqual(names([run(1, 'failure'), live(2, 'success', 'b')]), []);
  assert.deepEqual(names([live(1, 'failure', 'a'), live(2, 'failure', 'b')]), ['catalog 2']);
});
