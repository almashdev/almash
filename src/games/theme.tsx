'use client';
import { createContext, useContext, type ReactNode } from 'react';
import type { PrizeWord } from './play.ts';

// The prize games, one copy for every brand (REQ-078). The brand wraps its game stage in <GameTheme value={...}> with its
// class prefix (its games.css), its button classes, its colours and its words; the games read it here. The prize is
// always the one the database drew before the game opened: a game only shows it.

/** What every game gets: the prize the database drew, the prize table's words (most to least likely) for the layouts,
 *  whether the visitor asked for less motion, and the call that ends the animation. */
export interface GameProps { prize: PrizeWord; prizes: PrizeWord[]; reduced: boolean; onReveal: () => void }

export interface GameThemeValue {
  /** Class prefix of the brand's games.css (for example 'ajg' gives ajg-stage, ajg-live, ajg-play). */
  p: string;
  /** Button classes: the main action and the second choice. */
  primary: string;
  ghost: string;
  /** Short brand mark on the coin's heads and the pack cards' backs (for example 'aj'). */
  mark: string;
  pack: { brand: ReactNode; sub: string; art: string[] };
  /** Wheel slices: [common prize, other prizes, common prize between], their text colours, the rim and the hub. */
  wheel: { slices: [string, string, string]; text: [string, string, string]; ring: string; hub: string };
  plinko: { board: string; slot: string; mid: string; hitText: string; disc: string };
  /** 'prize' or 'discount' (Every box holds a ...), and what a scratch prize is off (for example 'off your stay'). */
  words: { prize: string; off: string };
}

const Ctx = createContext<GameThemeValue | null>(null);
export function GameTheme({ value, children }: { value: GameThemeValue; children: ReactNode }) { return <Ctx.Provider value={value}>{children}</Ctx.Provider>; }
export function useGameTheme(): GameThemeValue {
  const t = useContext(Ctx);
  if (!t) throw new Error('A game needs <GameTheme> around it.');
  return t;
}
