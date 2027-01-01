import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOUBLE_PRESS_MS, onePress } from './one-press.ts';

const form = {}, other = {}, send = {}, draft = {};

test('a double press sends a form once; another button, another form or a later press is sent', () => {
  const p = onePress();
  assert.equal(p.again(form, send, 1000), false, 'the first press');
  assert.equal(p.again(form, send, 1150), true, 'the second press of a double press');
  assert.equal(p.again(form, draft, 1200), false, 'another button of the form');
  assert.equal(p.again(other, draft, 1210), false, 'another form');
  assert.equal(p.again(other, draft, 1210 + DOUBLE_PRESS_MS), false, 'tried again a moment later');
});

test('a second press after a change, or on the next step, is never lost', () => {
  const p = onePress();
  assert.equal(p.again(form, send, 1000, 'name confirm'), false, 'refused by the form: tick the box');
  p.changed();
  assert.equal(p.again(form, send, 1100, 'name confirm'), false, 'the box is ticked, pressed again');
  assert.equal(p.again(form, send, 1200, 'email phone'), false, 'the same button, another step');
  assert.equal(p.again(form, send, 1300, 'email phone'), true, 'still a double press of that step');
});

test('a press after a refusal is sent; "Sent." in the middle of a double press, or an old refusal that goes away, is not', () => {
  const p = onePress();
  assert.equal(p.again(form, send, 1000, 'confirm', ''), false, 'the first press');
  assert.equal(p.again(form, send, 1200, 'confirm', 'A job is still open.'), false, 'refused, pressed again');
  assert.equal(p.again(form, send, 1300, 'confirm', 'A job is still open.'), true, 'a double press with the old refusal still there');
  assert.equal(p.again(form, send, 1350, 'confirm', ''), true, 'the old refusal went away while it sends');
});
