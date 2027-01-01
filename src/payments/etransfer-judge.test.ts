import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeRequest, readJudge, runEtransferJudge, type JudgeItem } from './etransfer-judge.ts';

const item: JudgeItem = {
  id: 'r1', sender: 'IDA BANK', amount_cents: 51000, message: null, sent: 'Dec 26 18:00', code: null,
  orders: [{ order: 'KT-2006', customer: 'Ida Moss', owed_cents: 51000, found: 'the amount is what is owed', words: ['Dec 26 17:30 customer: just sent 510'] }]
};
const answer = (o: unknown) => JSON.stringify(o);

test('only a sure answer that names an order it was given counts', () => {
  assert.equal(readJudge(answer({ order: 'kt-2006', sure: true, why: 'They wrote it' }), item).order, 'KT-2006');
  assert.equal(readJudge(answer({ order: 'KT-2006', sure: false, why: 'maybe' }), item).order, null);
  assert.equal(readJudge(answer({ order: 'KT-9999', sure: true, why: 'x' }), item).order, null);
  assert.equal(readJudge(answer({ order: 'KT-2006', sure: 'true' }), item).order, null);
  assert.equal(readJudge('no json', item).order, null);
});

test('each one is asked once, and a model that fails leaves it to a person', async () => {
  const said: unknown[] = [];
  const run = (content: string | null) => runEtransferJudge({
    due: async () => [item],
    said: async (p) => { said.push(p); return !!p.order; },
    ask: async () => { if (content === null) throw new Error('down'); return { ok: true, content, promptTokens: 1, outputTokens: 1, model: 'm' }; }
  });
  assert.deepEqual(await run(answer({ order: 'KT-2006', sure: true, why: 'They wrote that they sent 510' })), { asked: 1, recorded: 1 });
  assert.deepEqual(await run(null), { asked: 1, recorded: 0 });
  assert.deepEqual(said, [{ id: 'r1', order: 'KT-2006', why: 'They wrote that they sent 510' }, { id: 'r1', order: null, why: 'it did not answer' }]);
  assert.match(judgeRequest(item).user, /"amount":"\$510\.00"/);
});
