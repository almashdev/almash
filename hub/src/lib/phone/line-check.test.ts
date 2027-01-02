import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLine } from './line-check.ts';
import { listNumbers } from '../../../../packages/kit/src/comms/quo-api.ts';

const OUR = '+15550100000';
// the real reader of Quo's answer, with a made-up network: every address it asks is kept
const ask = async (status: number, body: unknown, lines = [OUR]) => {
  const asked: string[] = [];
  const f = (async (u: string, i?: RequestInit) => { asked.push(`${i?.method} ${new URL(u).pathname}`); return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
  return { ...(await checkLine(lines, () => listNumbers({ key: 'k', fetch: f }))), asked };
};
test('the account holds our number: held, with the id, and nothing but the list of numbers was asked', async () =>
  assert.deepEqual(await ask(200, { data: [{ id: 'PN1', number: '+15550109999' }, { id: 'PN2', number: '(555) 010-0000' }] }), { state: 'held', ids: ['PN2'], asked: ['GET /v1/phone-numbers'] }));
test('another account, an empty one, or no line: never held', async () => {
  assert.equal((await ask(200, { data: [{ id: 'PN1', number: '+15550109999' }] })).state, 'other_account');
  assert.equal((await ask(200, { data: [] })).state, 'other_account');
  assert.equal((await ask(200, { data: [{ id: 'PN1', number: OUR }] }, [])).state, 'other_account');
});
test('one of two lines is missing: not held', async () => assert.equal((await ask(200, { data: [{ id: 'PN1', number: OUR }] }, [OUR, '+15550100009'])).state, 'other_account'));
test('a refused key is told from a silent Quo, and neither counts as held', async () => {
  for (const s of [401, 403]) assert.equal((await ask(s, { message: 'no' })).state, 'key_refused');
  for (const s of [429, 500, 503]) assert.equal((await ask(s, {})).state, 'no_answer');
});
