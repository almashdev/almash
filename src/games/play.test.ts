import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wheelSlices, wheelStop, plinkoSlots, plinkoPath, handValue, deck, settle, cupSwaps, packCards, tearProgress, TORN, slotStrip, slotStops, dieFace, coinFlip, shortScale, JAR_MIN, JAR_MAX, jarRound, jarVerdict, jarCookies,
  type PrizeWord } from './play.ts';

// The games' show helpers (REQ-078: one copy for every brand). Brand rules tests keep only their own triggers.
const PRIZES: PrizeWord[] = [{ key: 'fee_25', short: '25%', label: '25% off the service fee' }, { key: 'fee_50', short: '50%', label: '50% off the service fee' }, { key: 'again', short: 'AGAIN', label: 'another go', replay: true }, { key: 'fee_100', short: '100%', label: 'No service fee' }];
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
test('the wheel: 12 slices, every prize on it, and it stops inside a slice of the drawn prize', () => {
  const s = wheelSlices(PRIZES);
  assert.equal(s.length, 12);
  for (const p of PRIZES) assert.ok(s.some((x) => x.key === p.key), p.key);
  assert.equal(s.filter((x) => x.key === 'fee_25').length, 6);
  for (const p of PRIZES) for (let i = 0; i < 500; i++) {
    const { degrees } = wheelStop(s, p.key, rand);
    assert.equal(s[Math.floor(((360 - (degrees % 360)) % 360) / 30)]!.key, p.key);
    assert.ok(degrees >= 5 * 360);
  }
});
test('Plinko: 9 slots, the rarest in the middle, every path ends in a slot of the prize', () => {
  const slots = plinkoSlots(PRIZES);
  assert.equal(slots.length, 9);
  assert.equal(slots[4]!.key, 'fee_100');
  for (const p of PRIZES) for (let i = 0; i < 500; i++) {
    const { slot, moves } = plinkoPath(slots, p.key, rand);
    assert.equal(moves.length, 8);
    assert.equal(moves.filter(Boolean).length, slot);
    assert.equal(slots[slot]!.key, p.key);
  }
});
test('blackjack: hand values, the dealer to 17, every outcome named', () => {
  assert.equal(handValue([1, 13]), 21);
  assert.equal(handValue([1, 1, 9]), 21);
  assert.equal(handValue([10, 9, 5]), 24);
  assert.equal(settle([10, 9, 5], [10, 7], () => 2).result, 'bust');
  assert.equal(settle([1, 12], [10, 7], () => 2).result, 'blackjack');
  assert.equal(settle([10, 9], [10, 6], () => 10).result, 'win');
  assert.equal(settle([10, 8], [10, 8], () => 2).result, 'push');
  assert.equal(settle([10, 6], [10, 9], () => 2).result, 'lose');
  const d = deck(rand); assert.equal(d.length, 52); assert.equal(d.filter((c) => c === 1).length, 4);
});
test('the cups shuffle seven times, never the same swap twice in a row', () => {
  const s = cupSwaps(rand);
  assert.equal(s.length, 7);
  for (let i = 1; i < s.length; i++) assert.notDeepEqual(s[i], s[i - 1]);
});
test('the card pack: five cards, the brand pictures first, the prize last; the strip opens past the line', () => {
  for (let i = 0; i < 50; i++) {
    const c = packCards(rand);
    assert.equal(c.length, 5);
    assert.deepEqual(c[4], { kind: 'prize' });
    const titles = c.slice(0, 4).map((x) => (x.kind === 'art' ? x.title : ''));
    assert.ok(titles.every(Boolean)); assert.equal(new Set(titles).size, 4);
  }
  const own = ['A', 'B', 'C', 'D', 'E'];
  for (const c of packCards(rand, 5, own).slice(0, 4)) assert.ok(c.kind === 'art' && own.includes(c.title));
  assert.equal(tearProgress(10, 110, 200), 0.5);
  assert.equal(tearProgress(0, 50, 0), 0);
  assert.ok(tearProgress(0, 130, 200) >= TORN);
});
test('the reels stop on the drawn prize three times; dice and coin are for show; long words shrink', () => {
  const strip = slotStrip(PRIZES);
  for (const p of PRIZES) for (const at of slotStops(strip, p.key, rand)) assert.equal(strip[at]!.key, p.key);
  for (let i = 0; i < 100; i++) { const f = dieFace(rand); assert.ok(f >= 1 && f <= 6); assert.ok(['heads', 'tails'].includes(coinFlip(rand))); }
  assert.equal(shortScale('25%'), 1); assert.ok(shortScale('AGAIN') < 1);
});

test('the cookie jar: a count in range, three ordered guesses with the right one among them, words for the guess, one cookie each', () => {
  for (let i = 0; i < 500; i++) {
    const r = jarRound(rand);
    assert.ok(r.count >= JAR_MIN && r.count <= JAR_MAX);
    assert.ok(r.choices[0]! < r.choices[1]! && r.choices[1]! < r.choices[2]! && r.choices.includes(r.count) && r.choices[0]! > 0);
    assert.equal(jarCookies(r.count, rand).length, r.count);
  }
  assert.deepEqual([jarVerdict(60, 60), jarVerdict(64, 60), jarVerdict(40, 60)], ['spot', 'close', 'off']);
});
