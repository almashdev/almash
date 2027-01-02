import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeposited, readEtransferNotice } from './etransfer-notice.ts';

const deposited = 'Hi Shop,\n\nThe $1,250.00 (CAD) you received from ZOE OBRIEN and it has been automatically deposited into your account.\nMessage: KT-1001 second half\nReference Number: CAbcd1234\n\nInterac e-Transfer';
test('a deposited e-Transfer: amount, sender, message and reference', () => {
  const n = readEtransferNotice('Interac e-Transfer: funds deposited', deposited.replace('The $1,250.00 (CAD) you received', "You've received $1,250.00 (CAD)"));
  assert.deepEqual(n, { amount_cents: 125000, sender_name: 'ZOE OBRIEN', memo: 'KT-1001 second half', bank_reference: 'CABCD1234', clear: true });
  assert.equal(isDeposited(`Funds deposited\n\nYou've received it\n${deposited}`), true);
});
test('one that waits to be accepted is not deposited', () => {
  const t = 'INTERAC e-Transfer: Sam Lee sent you money.\nSam Lee sent you $70.00 (CAD).\nDeposit your money\nReference: C1A2B3C4D5';
  assert.equal(readEtransferNotice('', t)?.amount_cents, 7000);
  assert.equal(readEtransferNotice('', t)?.sender_name, 'Sam Lee');
  assert.equal(isDeposited(t), false);
});
test('sent by us, asked for, cancelled, or another email: nothing', () => {
  for (const t of ['Interac e-Transfer: you sent $5.00 to Sam', 'Interac e-Transfer: Sam Lee requested money, $5.00 sent you a money request', 'Interac e-Transfer from Sam Lee sent you $5.00 has been cancelled', 'Your parcel for $5.00 was sent you']) assert.equal(readEtransferNotice('', t), null, t);
});
test('a second amount in a name or a message is seen', () => {
  assert.equal(readEtransferNotice('', "Interac e-Transfer. You've received $5.00 from Sam Lee and it has been automatically deposited.\nMessage: rest of $900.00\nReference: C1A2B3C4")?.clear, false);
});
test('Interac\'s own layout, and a message over several lines', () => {
  const n = readEtransferNotice("Interac e-Transfer: You've received $1,000.00 from parth and it has been automatically deposited.", 'Funds Deposited!\n\n$1,000.00\n\nMessage:\n\nfor my booking with you\nKT-1002\n\nReference Number:\n\nC1AP9h2kAY3e\n\nSent From:\n\nparth\n\nAmount:\n\n$1,000.00 (CAD)\n');
  assert.deepEqual(n, { amount_cents: 100000, sender_name: 'parth', memo: 'for my booking with you KT-1002', bank_reference: 'C1AP9H2KAY3E', clear: true });
});
test('the sender\'s own words never hide a payment, name another reference or cut the message', () => {
  const mail = (memo: string) => readEtransferNotice('Interac e-Transfer', `Sam Lee sent you $70.00 (CAD) and the money has been automatically deposited.\nMessage: ${memo}\nReference Number: C1A2B3C4D5`);
  for (const w of ['thanks for the reminder', 'expired permit', 'you sent the invoice', 'money request']) assert.equal(mail(w)?.amount_cents, 7000, w);
  assert.equal(mail('Reference: FAKE12345')?.bank_reference, 'C1A2B3C4D5');
  assert.equal(mail('x'.repeat(401))?.clear, false);
});
test('money we sent is not money received', () => {
  assert.equal(readEtransferNotice('Interac e-Transfer', 'Your money transfer to Sam Lee was deposited. $50.00\nMessage: refund KT-1001\nReference Number: C1A2B3C4D5'), null);
  assert.equal(readEtransferNotice('', 'Interac e-Transfer: Sam Lee sent you $25.50, from the bank')?.amount_cents, 2550);
});
