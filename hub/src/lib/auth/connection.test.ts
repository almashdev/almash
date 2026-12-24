import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connection } from './connection.ts';

test('one IPv6 network is one connection, whatever address it uses', () => {
  assert.equal(connection('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64');
  assert.equal(connection('2001:0DB8:0001:0002:ffff:1:2:3'), '2001:db8:1:2::/64');
  assert.equal(connection('2001:db8::5'), '2001:db8:0:0::/64');
  assert.notEqual(connection('2001:db8:1:3::1'), connection('2001:db8:1:2::1'));
  assert.equal(connection('192.0.2.7'), '192.0.2.7'); assert.equal(connection('::ffff:192.0.2.7'), '192.0.2.7'); assert.equal(connection('unknown'), 'unknown');
});
