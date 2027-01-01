import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptTwiml, nextStep, phoneLegTwiml, screenTwiml } from './person-call.ts';

test('the phone rings with our number, asks for 1, and reports that it rings', () => {
  const x = phoneLegTwiml({ phone: '+14165550101', callerId: '+14165550100', actionUrl: 'https://h.example.test/end?a=1&b=2', screenUrl: 'https://h.example.test/screen', ringingUrl: 'https://h.example.test/ringing' });
  assert.match(x, /callerId="\+14165550100" action="https:\/\/h\.example\.test\/end\?a=1&amp;b=2"/);
  assert.match(x, /<Number url="https:\/\/h\.example\.test\/screen" method="POST" statusCallbackEvent="ringing" statusCallback="https:\/\/h\.example\.test\/ringing"/);
  assert.match(x, />\+14165550101<\/Number>/);
  assert.throws(() => phoneLegTwiml({ phone: 'nobody', callerId: '+14165550100', actionUrl: '', screenUrl: '', ringingUrl: '' }), /Not a phone number/);
  const s = screenTwiml('https://h.example.test/accept?sid=CA1');
  assert.match(s, /numDigits="1"[^>]*action="https:\/\/h\.example\.test\/accept\?sid=CA1"/);
  assert.match(s, /Press 1 to take it/);
  assert.match(s, /<\/Gather><Hangup\/>/, 'a voicemail that presses nothing never takes the call');
  assert.equal(acceptTwiml(), '<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
});

test('the portal first, then the phone, then the message; a voicemail that picks up is not an answer', () => {
  const p = '+14165550101';
  assert.equal(nextStep({ outcome: 'ringing', leg: 'portal', dialStatus: 'completed', accepted: false, phone: p }), 'answered');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'portal', dialStatus: 'no-answer', callStatus: 'in-progress', accepted: false, phone: p }), 'phone');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'portal', dialStatus: 'no-answer', callStatus: 'in-progress', accepted: false, phone: null }), 'missed');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'portal', dialStatus: 'busy', callStatus: 'in-progress', accepted: false, phone: p }), 'missed', 'declined on purpose');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'portal', dialStatus: 'canceled', callStatus: 'completed', accepted: false, phone: p }), 'hung_up');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'phone', dialStatus: 'completed', callStatus: 'in-progress', accepted: false, phone: p }), 'missed', 'voicemail picked up, nobody pressed 1');
  assert.equal(nextStep({ outcome: 'ringing', leg: 'phone', dialStatus: 'completed', callStatus: 'completed', accepted: true, phone: p }), 'answered');
});

test('a call that is over, or not known, gets nothing: never their number again', () => {
  for (const outcome of ['answered', 'missed', 'hung_up', undefined])
    assert.equal(nextStep({ outcome, leg: 'portal', dialStatus: 'no-answer', callStatus: 'in-progress', accepted: false, phone: '+14165550101' }), 'over');
});
