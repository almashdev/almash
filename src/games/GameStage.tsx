'use client';
import { lazy, Suspense, type ComponentType } from 'react';
import { MuteButton, buzz, confetti, play as sfx } from '../fx/index.ts';
import type { GameKind } from './play.ts';
import { GameTheme, type GameProps, type GameThemeValue } from './theme.tsx';

// The stage of the prize card, one copy for every brand (REQ-078): one of the games, each in its own chunk, fetched only
// when it is shown. The kit's fx on every game: a tap sound on the game's buttons, a sound, a short buzz and confetti on
// the win (all muted by the sound switch, none with reduced motion), and the sound switch itself in the stage's corner.
// A brand with a game of its own look (CleanGuys' window wipe) passes it in `own`.

export type GameLoader = () => Promise<{ default: ComponentType<GameProps> }>;
export const GAME_LOADERS: Record<GameKind, GameLoader> = {
  wheel: () => import('./Wheel.tsx'), doors: () => import('./Doors.tsx'), scratch: () => import('./Scratch.tsx'), blackjack: () => import('./Blackjack.tsx'),
  cups: () => import('./Cups.tsx'), plinko: () => import('./Plinko.tsx'), pack: () => import('./Pack.tsx'), coin: () => import('./Coin.tsx'),
  dice: () => import('./Dice.tsx'), slots: () => import('./Slots.tsx'), drop: () => import('./Drop.tsx'), mystery: () => import('./Mystery.tsx'), jar: () => import('./Jar.tsx')
};
const cache = new Map<GameLoader, ComponentType<GameProps>>();
/** The lazy component for a game (the brand's own one when given). */
export function gameComponent(kind: GameKind, own?: Partial<Record<GameKind, GameLoader>>): ComponentType<GameProps> {
  const load = own?.[kind] ?? GAME_LOADERS[kind];
  let c = cache.get(load);
  if (!c) { c = lazy(load); cache.set(load, c); }
  return c;
}

export interface GameStageProps extends GameProps { kind: GameKind; theme: GameThemeValue; colours: string[]; own?: Partial<Record<GameKind, GameLoader>> }
export function GameStage({ kind, theme, colours, own, onReveal, ...p }: GameStageProps) {
  const Game = gameComponent(kind, own);
  const win = () => { sfx('reveal'); buzz(24); confetti({ colors: colours, count: 80, y: 0.55 }); onReveal(); };
  return (
    <GameTheme value={theme}>
      <div className="fxg" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-testid^="game-"]')) { sfx('tap'); buzz(8); } }}>
        <MuteButton className="fxg__mute" />
        <Suspense fallback={<div className={`${theme.p}-stage`} aria-busy="true" />}><Game {...p} onReveal={win} /></Suspense>
      </div>
    </GameTheme>
  );
}
