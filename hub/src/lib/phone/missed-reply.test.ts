import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planMissedCall, TEXTS, topicOf } from './missed-reply.ts';

const plan = (voicemail: string | null, calls = 1) => planMissedCall({ voicemail, calls });

test('a caller who needs somebody now is urgent, from the words alone', () => {
  for (const [v, topic] of [
    ['Hi, I’m locked out of the apartment and it’s cold', 'stuck'], ['I locked myself out', 'stuck'], ['we are stranded on the highway', 'stuck'], ['It was a no show, call me', 'stuck'],
    ['Nobody showed up for the ten o’clock job', 'stuck'], ['The crew never arrived', 'stuck'], ['the key box code doesn’t work', 'stuck'], ['I can’t get in', 'stuck'], ['your guys did not show up today', 'stuck'],
    ['There has been an accident with the van', 'danger'], ['Someone is hurt', 'danger'], ['the basement is flooding', 'danger'], ['somebody broke in last night', 'danger'],
    ['This is urgent, please call', 'urgent'], ['It’s an emergency', 'urgent']
  ] as const) { const p = plan(v); assert.deepEqual([p.topic, p.urgent, !!p.what], [topic, true, true], v); }
});
test('an ordinary voicemail alerts nobody', () => {
  for (const [v, topic] of [
    ['Hi, calling for a quote for gutter cleaning, no rush', 'price'], ['It is not an emergency, just checking on my refund', 'payment'], ['Nothing urgent, call me back when you can', 'other'],
    ['I would like to reschedule to Friday', 'change'], ['I applied last week and wanted to ask about the interview', 'job'], ['This is unacceptable, I want the manager', 'complaint'],
    ['Hi, it is Sue, how much is a quote', 'price'], ['Nobody answered so I am leaving a message', 'other'], ['Hi it’s Sam, call me back please', 'other']
  ] as const) { const p = plan(v); assert.deepEqual([p.topic, p.urgent], [topic, false], v); assert.ok(p.text, v); }
});
test('a third call in two hours is urgent; a sales call never is', () => {
  assert.deepEqual([plan(null, 3).topic, plan(null, 3).urgent, plan(null, 3).what], ['calls', true, 'They called 3 times in two hours']);
  assert.deepEqual([plan('about my invoice', 4).topic, plan('about my invoice', 4).urgent], ['payment', true]);
  assert.deepEqual([plan(null, 2).topic, plan(null, 2).urgent], ['none', false]);
  assert.deepEqual([plan('Press one to verify your Google listing, this is urgent', 5).urgent, plan('Press one to verify your Google listing').text], [false, null]);
});
test('nothing automatic goes to a lawyer, an insurer, a sales machine or somebody who asked for no texts', () => {
  assert.equal(plan('This is the law office of Example, please call').text, null);
  const adjuster = plan('I am the insurance adjuster for the accident on Main Street');
  assert.deepEqual([adjuster.urgent, adjuster.text], [true, null]);
  assert.equal(plan('Please don’t text me, just call about the price').text, null);
  assert.equal(topicOf('Business loan offers for you'), 'sales');
});
test('the texts are fixed: no business, no link, no number but 911, no long dash, short, and nothing the caller said', () => {
  for (const { text } of Object.values(TEXTS)) {
    assert.doesNotMatch(text, /almash|ajar|zillions|clean ?guys|ad ?runners|boook|buy ?back|token ?rocket|piggy ?bank|https?:|\.(ca|com|rent|ink)\b|[\u2013\u2014]|\$/i);
    assert.doesNotMatch(text.replace('911', ''), /\d/); assert.ok(text.length <= 160, text);
  }
  assert.equal(plan('locked out, my name is Zanzibar').text, TEXTS.stuck.text);
  assert.ok(Object.values(TEXTS).every((t) => /^[\x20-\x7e]+$/.test(t.text)));
});
