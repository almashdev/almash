import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outTheDoor, staffAgain, type Doors } from './send-out.ts';

const m = { id: 'm1', from: '+15550170000', to: '+15550170001', body: 'Hello' };
function doors(wa: Awaited<ReturnType<Doors['whatsapp']>>, second: 'sms' | 'none' = 'sms') {
  const log: unknown[][] = []; let asked = 0;
  const d: Doors = {
    call: async (name, ...a) => { log.push([name, ...a]); return (name === 'comms_door' ? (asked++ ? { via: second } : { via: 'whatsapp', from: '+15550179999' }) : undefined) as never; },
    whatsapp: async (o) => { log.push(['whatsapp', o.id]); return wa; }, text: async () => { log.push(['text']); return { ok: true, id: 'AC1' }; } };
  return { d, log, names: () => log.map((l) => l[0]) };
}
const quiet = async <T,>(f: () => Promise<T>) => { const e = console.error; console.error = () => undefined; try { return await f(); } finally { console.error = e; } };

test('a clear refusal goes as a text at once; no answer never does', async () => {
  const no = doors({ ok: false, error: 'WhatsApp 400', refused: true });
  assert.deepEqual(await quiet(() => outTheDoor(no.d, m)), { ok: true, id: 'AC1', channel: 'text' });
  assert.deepEqual(no.names(), ['comms_door', 'whatsapp', 'comms_wa_done', 'comms_door', 'text', 'comms_text_done']);
  const silent = doors({ ok: false, error: 'WhatsApp did not answer', refused: false });
  assert.deepEqual(await quiet(() => outTheDoor(silent.d, m)), { ok: true, id: 'wa-out:m1', channel: 'whatsapp' });
  assert.deepEqual(silent.log, [['comms_door', 'm1'], ['whatsapp', 'm1'], ['comms_wa_done', 'm1', 'wa-out:m1', false]]);
});
test('a question WhatsApp refuses is no text', async () => {
  const q = doors({ ok: false, error: 'WhatsApp 400', refused: true }, 'none');
  assert.equal((await quiet(() => outTheDoor(q.d, m))).ok, false);
  assert.ok(!q.names().includes('text'));
});
test('approved and not sent is never told as sent', () => {
  assert.deepEqual([staffAgain({ status: 'approved' }), staffAgain({ status: 'sent', via: 'whatsapp' }), staffAgain({ status: 'sent', via: 'sms' })],
    [{ sent: false }, { sent: true, channel: 'whatsapp' }, { sent: true, channel: 'text' }]);
});
