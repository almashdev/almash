import assert from 'node:assert/strict';
import test from 'node:test';
import { blockKeys, onlyList } from './block-keys.ts';
import type { Block } from './view.ts';

test('a form keeps its key when the page comes back with more or less above it, and two records never share one', () => {
  const form = (id: string, project: string): Block => ({ t: 'form', id, fields: [], submit: { act: 'note', label: 'Send', params: { project } } });
  const card = (b: Block): Block => ({ t: 'card', blocks: [{ t: 'p', text: 'x' }, b] });
  const a = form('note', '1'), b = form('note', '2');
  const before = blockKeys([a, card(b)]), after = blockKeys([{ t: 'p', text: 'New message' }, a, card(b)]);
  assert.deepEqual(after.slice(1), before);
  assert.equal(blockKeys([card(b)])[0], before[1]);   // the first record is gone
  assert.equal(new Set(blockKeys([a, a, b])).size, 3);
});

test('a form the app draws itself keeps its key too, so its "Saved." stays when the page is read again', () => {
  const own = (id: string): Block => ({ t: 'custom', key: 'form', props: { form: { t: 'form', id, fields: [], submit: { act: 'save', label: 'Save' } } } });
  const before = blockKeys([own('basics'), own('rental')]), after = blockKeys([{ t: 'note', tone: 'accent', text: 'Next: photos.' }, own('basics'), own('suggest'), own('rental')]);
  assert.deepEqual([after[1], after[3]], before);
  assert.deepEqual(blockKeys([{ t: 'custom', key: 'cards', props: { cards: [] } }, { t: 'custom', key: 'x' }]), ['0', '1']);
});

test('only a page that is one list says "nothing here" in the middle', () => {
  const list: Block = { t: 'list', items: [], empty: 'No documents yet.' };
  assert.equal(onlyList([{ t: 'quiet', text: 'Send a PDF.' }, list]), true);
  assert.equal(onlyList([{ t: 'h2', text: 'Plan' }, list, { t: 'h2', text: 'Deck' }, list]), false);
  assert.equal(onlyList([list, { t: 'form', id: 'f', fields: [], submit: { act: 'a', label: 'Add' } }]), false);
  assert.equal(onlyList([{ t: 'card', blocks: [list] }]), false);
  assert.equal(onlyList([{ t: 'h2', text: 'Your rewards' }, list]), false);
});
