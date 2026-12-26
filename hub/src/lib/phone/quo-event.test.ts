import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuo, signQuo, signQuoLegacy, verifyQuo } from '../../../../packages/kit/src/comms/quo.ts';
import { SAMPLES, OUR, THEM } from '../../../../packages/kit/src/comms/quo-samples.ts';
import { isMilestoneText, lineFor, permanentDbError, recordPayload } from './quo-event.ts';

// The hub's webhook (0018): a delivery is checked on the raw body first (fail closed), then read into one comms_record.
const SECRET = 'whsec_' + Buffer.from('hub test signing secret, 32 bytes').toString('base64');
const read = (k: keyof typeof SAMPLES) => parseQuo(JSON.stringify(SAMPLES[k]), null, [OUR])!;

test('webhook verification: signed current and legacy deliveries pass; anything else is refused', () => {
  const raw = JSON.stringify(SAMPLES.messageReceived); const now = 1_800_000_000;
  const h = signQuo(raw, SECRET, 'msg_9', now);
  const get = (x: Record<string, string>) => (n: string) => x[n] ?? null;
  assert.deepEqual(verifyQuo({ rawBody: raw, get: get(h), secrets: [SECRET], nowSeconds: now }), { ok: true, scheme: 'current', id: 'msg_9' });
  assert.equal(verifyQuo({ rawBody: raw, get: get(h), secrets: ['', SECRET], nowSeconds: now }).ok, true, 'the env secret may be empty and the stored key used');
  assert.equal(verifyQuo({ rawBody: raw, get: get(h), secrets: [], nowSeconds: now }).reason, 'no_secret');
  assert.equal(verifyQuo({ rawBody: raw.replace('hello', 'hellO'), get: get(h), secrets: [SECRET], nowSeconds: now }).reason, 'signature');
  assert.equal(verifyQuo({ rawBody: raw, get: get(h), secrets: [SECRET], nowSeconds: now + 600 }).reason, 'timestamp');
  assert.equal(verifyQuo({ rawBody: raw, get: get({}), secrets: [SECRET], nowSeconds: now }).reason, 'no_header');
  const legacy = Buffer.from('legacy secret').toString('base64');
  assert.equal(verifyQuo({ rawBody: raw, get: get(signQuoLegacy(raw, legacy, now * 1000)), secrets: [legacy], nowSeconds: now }).scheme, 'legacy');
});

test('a text keeps its words and its length; STOP and START are read from texts that came in', () => {
  const p = recordPayload(read('messageReceived'));
  assert.deepEqual([p.ext_id, p.channel, p.direction, p.number, p.status, p.body, p.text_length, p.keyword], ['AC-message', 'text', 'in', THEM, 'received', 'hello', 5, null]);
  const stop = recordPayload(parseQuo(JSON.stringify(SAMPLES.messageReceived).replace('"text":"hello"', '"text":"STOP"'), null, [OUR])!);
  assert.equal(stop.keyword, 'stop'); assert.equal(stop.no_reply, 'stop');
  assert.equal(p.no_reply, null, 'a customer\'s text needs a reply');
  const code = recordPayload(parseQuo(JSON.stringify(SAMPLES.messageReceived).replace('"text":"hello"', '"text":"Your login code is 482913"'), null, [OUR])!);
  assert.equal(code.no_reply, 'code', 'a code text needs no reply (0028)');
  const out = recordPayload(parseQuo(JSON.stringify(SAMPLES.messageDelivered).replace('"text":"hello"', '"text":"stop"'), null, [OUR])!);
  assert.deepEqual([out.direction, out.status, out.keyword, out.no_reply], ['out', 'delivered', null, null], 'our own text saying stop opts nobody out');
  assert.deepEqual([recordPayload(read('messageFailed')).status, recordPayload(read('messageFailed')).error_code], ['failed', '30006']);
});

test('calls: status from the event; recordings, transcripts, summaries and voicemails land on the call without a status', () => {
  assert.equal(recordPayload(read('callRinging')).status, 'ringing');
  assert.deepEqual([recordPayload(read('callMissed')).status, recordPayload(read('callMissed')).ext_id], ['missed', 'AC-call-missed']);
  const rec = recordPayload(read('callRecording'));
  assert.deepEqual([rec.ext_id, rec.status, (rec.recordings as Array<{ url: string }>)[0]!.url], ['AC-call', null, 'https://recordings.example.com/REabc123.mp3']);
  const tr = recordPayload(read('callTranscript'));
  assert.deepEqual([tr.ext_id, tr.status, (tr.transcript as unknown[]).length], ['AC-call', null, 2]);
  const vm = recordPayload(read('callVoicemail'));
  assert.deepEqual([vm.ext_id, vm.status, vm.voicemail_url, vm.number], ['AC-call-missed', null, 'https://recordings.example.com/VM123.mp3', THEM]);
});

test('the line: the number the delivery names when it is ours, else the first line', () => {
  assert.equal(lineFor(read('messageReceived'), [OUR]), OUR);
  assert.equal(lineFor({ line_number: '+15550009999' }, [OUR]), null, 'another number in the workspace is ignored');
  assert.equal(lineFor({ line_number: null }, [OUR]), OUR, 'no number named: the line');
  assert.equal(lineFor({ line_number: null }, []), null);
});

test('bad data from Quo is acknowledged (no retries); anything else is retried', () => {
  assert.deepEqual(['22007', '22P02', '23514', '23505', '40001', undefined].map(permanentDbError), [true, true, true, false, false, false]);
});

test('the hub\'s own milestone text is known, a customer\'s words are not', () => {
  const t = (direction: string, body: string) => isMilestoneText({ channel: 'text', direction, body });
  assert.equal(t('out', 'Milestone. All businesses: 25 visitors at once; Boook: 5 requests in a day.'), true);
  assert.equal(t('in', 'Milestone. All businesses: 25 visitors at once.'), false);
  assert.equal(t('out', 'Milestone birthday coming up, see you then'), false);
});
