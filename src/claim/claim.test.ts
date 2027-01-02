import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimActs, claimLine, passwordProblem, stepLine, stepsOf, type ClaimRow } from './model.ts';

const row = (x: Partial<ClaimRow>): ClaimRow => ({ id: '1', business: 'Pine', slug: 'pine', place: null, website: null, email: 'a@pine.example.test', name: null, via: 'page', status: 'check', proof: null, proof_note: null, proven_at: null, step: null, docs: [], reminders: 0, why: null, terms_name: null, terms_at: null, created_at: '', done_at: null, ...x });
test('staff: a finished claim is undone by an Admin only, a document is accepted only when there is one', () => {
  const names = (x: Partial<ClaimRow>, admin = false) => claimActs(row(x), admin).map((a) => a.do).join();
  assert.equal(names({}), 'call,refuse');
  assert.equal(names({ docs: [{ id: '1', at: 'x' }] }), 'call,document,refuse');
  assert.equal(names({ status: 'done', proof: 'invite' }), '');
  assert.equal(names({ status: 'done', proof: 'invite' }, true), 'undo');
  assert.equal(names({ status: 'proven', proof: 'invite' }), 'end');
  assert.equal(names({ status: 'ended', done_at: 'x' }, true), 'undo', 'the person deleted the account: still undone by an Admin');
  assert.equal(names({ status: 'ended' }, true), '');
});
test('staff see which proof was used, and that a link not yet opened is no proof', () => {
  assert.match(claimLine(row({ status: 'done', proof: 'site_domain', proven_at: 'x', terms_name: 'Pat' })), /Proof: link to an address at its website's domain\. terms signed by Pat/);
  assert.match(claimLine(row({ status: 'sent', proof: 'call', proof_note: 'Lee' })), /Waiting on: checked by phone \(Lee\)/);
  assert.match(claimLine(row({})), /No proof yet/);
  assert.match(claimLine(row({ docs: [{ id: '1', at: 'x' }, { id: '2', at: 'y' }] })), /2 documents sent/);
  assert.match(claimLine(row({ site_moved: true })), /do not trust the phone number there/);
});
test('the steps leave the password out for an address that has one', () => {
  assert.deepEqual(stepsOf({ asks_password: false }), ['details', 'terms']);
  assert.equal(stepLine({ asks_password: true }, 'terms'), 'Step 3 of 3');
  assert.equal(passwordProblem('123456789'), 'Use at least 10 characters.');
  assert.equal(passwordProblem('1234567890'), '');
});
