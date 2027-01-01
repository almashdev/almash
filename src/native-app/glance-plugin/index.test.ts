import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { alertsFromApple } = createRequire(import.meta.url)('./index.cjs') as { alertsFromApple: (ios: { entitlements?: Record<string, unknown> }) => void };

test('a store build is signed for real alerts; a value the brand sets itself and its other entitlements stay', () => {
  const none: { entitlements?: Record<string, unknown> } = {}; alertsFromApple(none);
  assert.deepEqual(none.entitlements, { 'aps-environment': 'production' });
  const own = { entitlements: { 'aps-environment': 'development', other: 1 } }; alertsFromApple(own);
  assert.deepEqual(own.entitlements, { 'aps-environment': 'development', other: 1 });
});
