import test from 'node:test';
import assert from 'node:assert/strict';
import { demoEmail, isDemoEmail, isDemoPhone, refuseDemoRecipient } from './index.ts';
test('demo addresses', () => {
  assert.equal(demoEmail('Guest One!'), 'guestone@demo.example.test');
  assert.ok(isDemoEmail(' Guest@Demo.Example.Test '));
  assert.ok(!isDemoEmail('pat@example.test'));
  assert.ok(!isDemoEmail('x@evil-demo.example.test.com'));
});
test('demo phones are 555 01xx', () => {
  assert.ok(isDemoPhone('+1 (555) 0123'));
  assert.ok(isDemoPhone('+1 416 555 0142'));
  assert.ok(!isDemoPhone('+1 416 555 1234'));
  assert.ok(!isDemoPhone('+1 416 555 0242'));
});
test('refuse', () => { assert.ok(refuseDemoRecipient({ email: 'a@demo.example.test' })); assert.ok(!refuseDemoRecipient({ email: 'a@x.com', phone: null })); });
