import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, matchRoute } from './view-registry.ts';

test('matchRoute fills params and rests', () => {
  assert.deepEqual(matchRoute('/staff/leads/:id', '/staff/leads/a%20b'), { id: 'a b' });
  assert.equal(matchRoute('/staff/leads/:id', '/staff/leads'), null);
  assert.deepEqual(matchRoute('/guide/*', '/guide/a/b'), { rest: 'a/b' });
});
test('literal routes win over params', async () => {
  const r = createRegistry<null>();
  const doc = (t: string) => async () => ({ title: t, blocks: [] });
  r.view({ route: '/x/:id', auth: 'public', get: doc('param') });
  r.view({ route: '/x/new', auth: 'public', get: doc('literal') });
  assert.equal((await r.find('/x/new')!.def.get(null)).title, 'literal');
  assert.equal(r.find('/x/9')!.params.id, '9');
  assert.equal(r.find('/nope'), null);
});
