'use client';
// A small "who is here" card for a home page: how many people are on the site, today and this week, on a turning globe. Counts
// only, from the same signed-in route: a dot is a city, nobody can be opened. Draws on a plain canvas (44 KB of outlines), and
// only once it is on screen; the full map is one tap away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, SOUTHERN_ONTARIO, filesAt, type Bounds } from './config.ts';
import { readPalette } from './palette.ts';
import type { MapView } from './engine.ts';
import { useLiveMap } from './use-live-map.ts';
import { useDark, type Theme } from './theme.ts';

export interface VisitorPulseProps { endpoint: string; initial?: unknown; /** the Live map's page */ href: string; home?: Bounds; theme?: Theme; assets?: string; title?: string; linkText?: string }
export function VisitorPulse({ endpoint, initial, href, home = SOUTHERN_ONTARIO, theme = 'auto', assets = ASSETS, title = 'On the site now', linkText = 'Open the live map' }: VisitorPulseProps) {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), view = useRef<MapView | null>(null);
  const { data, refused } = useLiveMap(endpoint, initial, { light: false }), dark = useDark(root, theme), [ready, setReady] = useState(false), homeKey = home.join(',');
  const pins = useMemo(() => (data?.pins ?? []).filter((p) => p.kind === 'visitor' && p.live && p.lat !== null).map((p) => ({ id: p.id, lng: p.lng!, lat: p.lat!, kind: p.kind, live: true, level: null, score: 1 })), [data]);
  useEffect(() => {
    const box = stage.current;
    if (!box) return;
    let gone = false, mine: MapView | null = null;
    const start = async () => {
      const { CanvasMap } = await import('./canvas.ts');
      if (gone || !root.current) return;
      const m = new CanvasMap(box, { select: () => undefined, moved: () => undefined }, { files: filesAt(assets), home: homeKey.split(',').map(Number) as Bounds, detail: false, lite: true, palette: readPalette(root.current, dark), scale: 1, wall: false });
      m.view('globe');
      if (!(await m.start()) || gone) { m.destroy(); return; }
      mine = view.current = m; setReady(true);
    };
    const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); void start(); } }, { rootMargin: '200px' });
    o.observe(box);
    return () => { gone = true; o.disconnect(); view.current = null; mine?.destroy(); };
  }, [assets, homeKey]); // eslint-disable-line react-hooks/exhaustive-deps -- a theme change repaints below
  useEffect(() => { if (view.current && root.current) view.current.restyle(readPalette(root.current, dark)); }, [dark, ready]);
  useEffect(() => { view.current?.setPins(pins); }, [pins, ready]);
  if (refused && !data) return null;
  return (
    <section ref={root} className="lm lm-pulse" data-theme={dark ? 'dark' : 'light'} aria-label={title}>
      <div className="lm-pulse__globe"><div ref={stage} className="lm-stage" aria-hidden="true" /></div>
      <div className="lm-pulse__text">
        <p className="lm-pulse__now"><b>{data ? data.live_now : '...'}</b><span>{title}</span></p>
        <p className="lm-pulse__rest">{data ? `${data.today} today, ${data.days.reduce((a, d) => a + d.n, 0)} in the last 7 days` : 'Loading'}</p>
        <a className="lm-btn" href={href}>{linkText}</a>
      </div>
    </section>
  );
}
