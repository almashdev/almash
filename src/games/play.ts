// The show part of the prize games, one copy for every brand (REQ-078): pure helpers the games use to lay out the
// wheel, the board, the reels and the cards. The prize is always the one the database drew before the game opened;
// nothing here changes it. Each brand's rules.ts keeps its own triggers and memory and re-exports these.

/** Every game the kit has; a brand turns on the ones it shows. */
export type GameKind = 'wheel' | 'doors' | 'scratch' | 'blackjack' | 'cups' | 'plinko' | 'pack' | 'coin' | 'dice' | 'slots' | 'drop' | 'mystery' | 'jar';

/** A prize's words; replay: "another go", a second game. */
export interface PrizeWord { key: string; short: string; label: string; replay?: boolean; rare?: boolean }

/** The wheel's 12 slices: the most common prize on every other slice, the rest in turn between them (the rarest once
 *  or twice), so the wheel looks lively; the terms say the chances differ. Every prize is on the wheel: with more
 *  prizes than the slices between, some of the common prize's slices give way to them. */
export function wheelSlices(prizes: PrizeWord[], n = 12): PrizeWord[] {
  if (!prizes.length) return [];
  if (prizes.length === 1) return Array.from({ length: n }, () => prizes[0]!);
  const [top, ...rest] = prizes;
  // rest in the order of the table (most to least likely); the rarer ones appear less often
  const cycle: PrizeWord[] = [];
  rest.forEach((p, i) => { for (let k = 0; k < Math.max(1, rest.length - i); k++) cycle.push(p); });
  const spread: PrizeWord[] = [];
  const pool = [...cycle];
  // interleave so equal prizes are apart
  while (pool.length) { for (const p of rest) { const j = pool.indexOf(p); if (j >= 0) { spread.push(p); pool.splice(j, 1); } } }
  const out = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? top! : spread[((i - 1) / 2) % spread.length]!));
  // a prize that found no slice takes one of the common prize's, from the far side
  const missing = rest.filter((p) => !out.includes(p));
  missing.forEach((p, k) => { out[n - 2 - 2 * k] = p; });
  return out;
}

/** Where the wheel stops: total degrees to turn so the pointer (at the top) rests inside a slice showing the prize.
 *  near: stop close to the edge next to another prize, for a near miss. */
export function wheelStop(slices: PrizeWord[], key: string, r: () => number, turns = 5, near = true): { index: number; degrees: number } {
  const matches = slices.map((s, i) => (s.key === key ? i : -1)).filter((i) => i >= 0);
  const index = matches.length ? matches[Math.floor(r() * matches.length)]! : 0;
  const size = 360 / slices.length;
  // inside the slice: 15% to 85% of its width, or 8% to 18% from an edge for a near miss
  const within = near ? (r() < 0.5 ? 0.08 + r() * 0.1 : 0.82 + r() * 0.1) : 0.15 + r() * 0.7;
  const at = index * size + within * size; // the angle of the slice point that must come to the top
  return { index, degrees: turns * 360 + (360 - at) };
}

/** Plinko's slots (rows + 1): the rarest prize in the middle, then the next rarest beside it, left and right in turn,
 *  the most common at the sides. Every prize has a slot while there are slots enough. */
export function plinkoSlots(prizes: PrizeWord[], rows = 8): PrizeWord[] {
  const n = rows + 1;
  if (!prizes.length) return [];
  const rarest = [...prizes].reverse(); // least likely first
  const mid = Math.floor(n / 2);
  const out: PrizeWord[] = Array.from({ length: n }, () => prizes[0]!);
  // the order outwards from the middle: mid, mid-1, mid+1, mid-2, mid+2, ...
  const order = [mid];
  for (let d = 1; order.length < n; d++) { if (mid - d >= 0) order.push(mid - d); if (mid + d < n) order.push(mid + d); }
  rarest.slice(0, n).forEach((p, i) => { out[order[i]!] = p; });
  return out;
}

/** A path down the pegs (true: right) that ends in a slot showing the prize. It stays near the middle as long as it
 *  can and turns off late, so the disc passes the big prizes (a near miss) and still lands where the draw says. */
export function plinkoPath(slots: PrizeWord[], key: string, r: () => number): { slot: number; moves: boolean[] } {
  const rows = slots.length - 1;
  const matches = slots.map((s, i) => (s.key === key ? i : -1)).filter((i) => i >= 0);
  const slot = matches.length ? matches[Math.floor(r() * matches.length)]! : Math.floor(rows / 2);
  let right = slot, left = rows - slot;
  const moves: boolean[] = [];
  for (let i = 0; i < rows; i++) {
    const remaining = rows - i;
    let go: boolean;
    if (right === remaining) go = true; // only rights left to reach the slot
    else if (left === remaining) go = false;
    else {
      const pos = moves.filter(Boolean).length - i / 2; // left of the middle when negative
      go = pos < 0 ? true : pos > 0 ? false : r() < 0.5;
    }
    moves.push(go);
    if (go) right--; else left--;
  }
  return { slot, moves };
}

/** Blackjack: the value of a hand (aces 1 or 11). */
export function handValue(cards: number[]): number {
  let total = 0, aces = 0;
  for (const c of cards) { if (c === 1) { aces++; total += 11; } else total += Math.min(c, 10); }
  while (total > 21 && aces) { total -= 10; aces--; }
  return total;
}

/** A shuffled deck of ranks 1 (ace) to 13 (king), four of each. */
export function deck(r: () => number): number[] {
  const d = Array.from({ length: 52 }, (_, i) => (i % 13) + 1);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j]!, d[i]!]; }
  return d;
}

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';
/** The dealer draws to 17; the result of the hand (the prize is the same whatever happens). */
export function settle(player: number[], dealer: number[], draw: () => number): { dealer: number[]; result: HandResult } {
  const p = handValue(player);
  const d = [...dealer];
  if (p > 21) return { dealer: d, result: 'bust' };
  if (p === 21 && player.length === 2) return { dealer: d, result: 'blackjack' };
  while (handValue(d) < 17) d.push(draw());
  const dv = handValue(d);
  return { dealer: d, result: dv > 21 || p > dv ? 'win' : p === dv ? 'push' : 'lose' };
}

/** The cups' shuffle: a list of swaps (pairs of positions) for about three seconds of motion. */
export function cupSwaps(r: () => number, count = 7): Array<[number, number]> {
  const pairs: Array<[number, number]> = [[0, 1], [1, 2], [0, 2]];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    let p = pairs[Math.floor(r() * 3)]!;
    if (out.length && out[out.length - 1]![0] === p[0] && out[out.length - 1]![1] === p[1]) p = pairs[(pairs.indexOf(p) + 1) % 3]!;
    out.push(p);
  }
  return out;
}
/** a prize's words on a small surface (a wheel slice, a reel, a Plinko slot): the font scale for its short word,
 *  1 up to four letters ("$100", "FREE"), smaller for a longer one ("REPLAY"). */
export const shortScale = (short: string) => (short.length <= 4 ? 1 : 4 / short.length);

/** The card pack: five cards, four of the brand's own picture cards (never a real trading card design) and the prize
 *  last. `art` is the brand's titles (theme pack.art); at least count - 1 of them. */
export type PackCard = { kind: 'art'; title: string; hue: number } | { kind: 'prize' };
const ART = ['Good day', 'Big plans', 'Weekend', 'Fresh start', 'Lucky find', 'Day off', 'Bright idea', 'Sunny side'];
export function packCards(r: () => number, count = 5, art: readonly string[] = ART): PackCard[] {
  const pool = [...art];
  const cards: PackCard[] = [];
  for (let i = 0; i < count - 1; i++) {
    const j = Math.floor(r() * pool.length);
    cards.push({ kind: 'art', title: pool.splice(j, 1)[0]!, hue: Math.floor(r() * 360) });
  }
  return [...cards, { kind: 'prize' }];
}
/** How far the top strip is torn (0 to 1) after a drag from x0 to x across a pack w wide; open at 0.6. */
export const tearProgress = (x0: number, x: number, w: number) => (w <= 0 ? 0 : Math.max(0, Math.min(1, Math.abs(x - x0) / w)));
export const TORN = 0.6;

/** The slot machine: three reels of the prize table's words (each prize at least once, the common ones more
 *  often, the rare ones once), and where each reel stops so the middle row shows the drawn prize three times. The
 *  first two reels often pass a bigger prize just before they stop. */
export function slotStrip(prizes: PrizeWord[], n = 12): PrizeWord[] { return wheelSlices(prizes, n); }
export function slotStops(strip: PrizeWord[], key: string, r: () => number, reels = 3): number[] {
  const at = strip.map((s, i) => (s.key === key ? i : -1)).filter((i) => i >= 0);
  const pick = () => (at.length ? at[Math.floor(r() * at.length)]! : 0);
  return Array.from({ length: reels }, pick);
}
/** A die's face (1 to 6). The dice and the coin are for show: whatever they land on, the prize is the one drawn. */
export const dieFace = (r: () => number) => 1 + Math.min(5, Math.floor(r() * 6));
export type CoinSide = 'heads' | 'tails';
export const coinFlip = (r: () => number): CoinSide => (r() < 0.5 ? 'heads' : 'tails');
/** The mystery boxes: three closed boxes; whichever is picked opens on the drawn prize, the other two stay shut. */
export const MYSTERY_BOXES = 3;

/** The cookie jar (CarmaCars REQ-1250): a jar holds JAR_MIN to JAR_MAX cookies; the player picks one of three guesses, one
 *  of them right. Like the coin and the dice it is for show: whatever the guess, the prize is the one the database drew. */
export const JAR_MIN = 24, JAR_MAX = 96;
export interface JarRound { count: number; choices: number[] }
/** One round: the cookies in the jar and three different guesses (one under, the right count, one over). The wrong
 *  guesses are 12 to 40 percent off the count. */
export function jarRound(r: () => number): JarRound {
  const count = JAR_MIN + Math.min(JAR_MAX - JAR_MIN, Math.floor(r() * (JAR_MAX - JAR_MIN + 1)));
  const off = () => Math.max(6, Math.round(count * (0.12 + r() * 0.28)));
  const lo = Math.max(JAR_MIN - 8, count - off()), hi = count + off();
  return { count, choices: [lo, count, hi] };
}
/** The words after the guess: spot on, within 10 percent, or not quite (every guess still wins the prize). */
export function jarVerdict(guess: number, count: number): 'spot' | 'close' | 'off' {
  if (guess === count) return 'spot';
  return Math.abs(guess - count) <= Math.max(2, count * 0.1) ? 'close' : 'off';
}
/** Where each cookie lies in the jar (x and y in percent of the jar's inside, y 0 at the bottom, a little rotation). The
 *  cookies fill from the bottom in rows, so the pile's height tells the count. */
export function jarCookies(count: number, r: () => number): Array<{ x: number; y: number; turn: number }> {
  const perRow = 9;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow), col = i % perRow;
    const shift = row % 2 ? 0.5 : 0;
    return { x: Math.min(94, Math.max(6, ((col + shift + 0.5) / (perRow + 0.5)) * 100 + (r() - 0.5) * 3)), y: row * 8.5 + 3 + (r() - 0.5) * 2, turn: Math.round(r() * 360) };
  });
}
