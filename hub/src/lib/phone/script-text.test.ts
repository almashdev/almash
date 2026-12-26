import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScripts, scriptText } from './script-text.ts';

test('scripts open on what is saved and come back the same', () => {
  const text = { situations: 'Asks for a price: Ask what: exactly; Give it\nIs angry: Listen', faq: 'Open Sunday? | Yes, 10 to 4' };
  const r = readScripts(text.situations, text.faq);
  assert.ok('scripts' in r);
  assert.deepEqual(scriptText(r.scripts), text);
});
test('a line that would be lost is refused by its number', () => {
  const r = readScripts('Asks for a price: Ask\nno steps here', 'no bar');
  assert.ok('errors' in r);
  assert.match(r.errors.situations!, /^Line 2 /);
  assert.match(r.errors.faq!, /^Line 1 /);
});
