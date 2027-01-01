'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { jarCookies, jarRound, jarVerdict } from './play.ts';
import { useGameTheme, type GameProps } from './theme.tsx';

// Cookie jar (CarmaCars REQ-1250): a jar of cookies, three guesses of how many. Pick one and the lid lifts and the cookies
// are counted. Right guess or not, the prize is the one the database drew; the jar is for show. With reduced motion the
// count shows at once. Self-styled (inline), so a brand needs no CSS for it; the buttons use the brand's own classes.
const JAR: CSSProperties = { position: 'relative', width: 150, height: 190, marginTop: 4 };
const GLASS: CSSProperties = { position: 'absolute', left: 0, right: 0, top: 20, bottom: 0, border: '4px solid #111', borderRadius: '14px 14px 22px 22px', background: '#f4f9ff', overflow: 'hidden' };
const COOKIE: CSSProperties = { position: 'absolute', width: 17, height: 17, borderRadius: '50%', background: '#b8793a', border: '1.5px solid #6b3f17',
  backgroundImage: 'radial-gradient(circle at 30% 35%, #3a2210 0 1.6px, transparent 2px), radial-gradient(circle at 68% 60%, #3a2210 0 1.6px, transparent 2px), radial-gradient(circle at 45% 78%, #3a2210 0 1.4px, transparent 2px)' };
const COUNT: CSSProperties = { position: 'absolute', right: -6, bottom: -6, minWidth: 48, padding: '4px 10px', textAlign: 'center', background: '#111', color: '#fff', borderRadius: 999, fontSize: '1.25rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', zIndex: 3 };

export default function Jar({ prize, reduced, onReveal }: GameProps) {
  const t = useGameTheme(); const p = t.p;
  const round = useMemo(() => jarRound(Math.random), []);
  const cookies = useMemo(() => jarCookies(round.count, Math.random), [round.count]);
  const [guess, setGuess] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function pick(g: number) {
    if (guess !== null) return;
    setGuess(g);
    if (reduced) { setShown(round.count); timers.current.push(setTimeout(onReveal, 700)); return; }
    const step = Math.max(1, Math.ceil(round.count / 24));
    for (let n = step, at = 0; ; n += step, at += 45) {
      const v = Math.min(n, round.count);
      timers.current.push(setTimeout(() => setShown(v), 400 + at));
      if (v >= round.count) { timers.current.push(setTimeout(onReveal, 400 + at + 1200)); break; }
    }
  }
  const done = guess !== null && shown >= round.count;
  const verdict = guess === null ? null : jarVerdict(guess, round.count);
  return (
    <div className={`${p}-stage`}>
      <div style={JAR} aria-hidden="true">
        <span style={{ position: 'absolute', left: 14, right: 14, top: 0, height: 22, background: '#111', borderRadius: 6, zIndex: 2, transition: reduced ? 'none' : 'transform 300ms ease-out',
          transform: guess !== null ? 'translate(34px, -20px) rotate(18deg)' : undefined }} />
        <span style={GLASS}>
          {cookies.map((c, i) => <span key={i} style={{ ...COOKIE, left: `${c.x}%`, bottom: `${c.y}%`, opacity: guess === null || i < shown ? 1 : 0.55, transform: `translate(-50%, 0) rotate(${c.turn}deg)` }} />)}
        </span>
        {guess !== null ? <b style={COUNT} data-testid="jar-count">{shown}</b> : null}
      </div>
      <p className={`${p}-live`} aria-live="polite">{done ? <>{verdict === 'spot' ? 'Spot on! ' : verdict === 'close' ? 'So close! ' : 'Not quite, but '}There were {round.count} cookies. You win <b>{prize.label}</b></>
        : guess !== null ? 'Counting the cookies...' : `How many cookies are in the jar? Every guess wins a ${t.words.prize}.`}</p>
      <div style={{ display: 'flex', gap: 8, width: '100%' }}>
        {round.choices.map((g, i) => (
          <button key={g} type="button" className={t.primary} style={{ flex: 1, minWidth: 0 }} onClick={() => pick(g)} disabled={guess !== null}
            data-testid={i === 0 ? 'game-action' : `game-guess-${i + 1}`}>{g}</button>
        ))}
      </div>
    </div>
  );
}
