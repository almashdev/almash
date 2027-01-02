'use client';
import { useEffect, useState, type RefObject } from 'react';
import { pageIsDark } from './palette.ts';
export type Theme = 'auto' | 'light' | 'dark';
/** Dark or light: as told, or as the page behind the map is painted (followed when the page changes). */
export function useDark(ref: RefObject<HTMLElement | null>, theme: Theme): boolean {
  const [dark, set] = useState(theme === 'dark');
  useEffect(() => {
    if (theme !== 'auto') { set(theme === 'dark'); return; }
    const look = () => { if (ref.current) set(pageIsDark(ref.current)); };
    look();
    const m = new MutationObserver(() => requestAnimationFrame(look)), q = matchMedia('(prefers-color-scheme: dark)');
    for (const el of [document.documentElement, document.body]) m.observe(el, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    q.addEventListener('change', look);
    return () => { m.disconnect(); q.removeEventListener('change', look); };
  }, [ref, theme]);
  return dark;
}
