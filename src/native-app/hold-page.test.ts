import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdPage, noSwipeBack } from './hold-page.ts';

test('the page around a box stands still while a finger draws, and moves again after (REQ-135)', () => {
  const set: string[] = [];
  const node = (nodeName: string, parentElement?: object) => ({ nodeName, parentElement, setNativeProps: (p: { scrollEnabled?: boolean }) => { set.push(`${nodeName} ${p.scrollEnabled}`); } });
  const letGo = holdPage(node('RN:View', node('RN:View', node('RN:RCTScrollView', node('RN:View')))));
  assert.deepEqual(set, ['RN:RCTScrollView false']);
  letGo(); letGo();
  assert.deepEqual(set, ['RN:RCTScrollView false', 'RN:RCTScrollView true']);
  assert.doesNotThrow(() => holdPage(null)());
});

test('a sideways stroke never goes back a page, in every stack around the box (REQ-135)', () => {
  const set: string[] = [];
  const nav = (name: string, up?: object) => ({ getParent: () => up, setOptions: (o: object) => { set.push(`${name} ${JSON.stringify(o)}`); } });
  noSwipeBack(nav('page', nav('tabs')));
  assert.deepEqual(set, ['page {"fullScreenGestureEnabled":false}', 'tabs {"fullScreenGestureEnabled":false}']);
  assert.doesNotThrow(() => noSwipeBack(null));
});
